import { execFileSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rmSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { runExperiment, settings } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from '@showtape/p6-work/cli-package';
import { Project, type Answer } from './project.js';
import { accentOf, draft, price, PRICE, TOKENS, tokens } from './sample-pieces.js';

/**
 * P6-ui: design tokens and a React component, published in the workspace and added to applications.
 *
 * It publishes four versions the first time and none after that. They cannot be deleted.
 */
const DRAFT = 'showtape-draft';
const INSTALLED = `ductape/ui/installed/${PRICE}/index.tsx`;
const author = new Project('author');
const shop = new Project('shop', { react: '^19' });

/** Problem codes in a validation, such as UI_SECRET. */
async function problemsIn(code: string): Promise<string> {
  author.author(DRAFT, draft(code));
  const { text } = await author.run('validate', DRAFT, '--json');
  return [...text.matchAll(/"code":\s*"(\w+)"/g)].map((match) => match[1]).join(', ');
}

/** Builds the shop's page with a real bundler, runs it, and returns the HTML and the stylesheet. */
async function buildShop(): Promise<{ html: string; css: string }> {
  shop.write(
    'page.tsx',
    `import { renderToStaticMarkup } from 'react-dom/server';
import { Price } from '#ui/${PRICE}';
console.log(renderToStaticMarkup(<Price kobo={450000} />));
`,
  );
  await build({
    entryPoints: [join(shop.folder, 'page.tsx')],
    outdir: join(shop.folder, 'built'),
    outExtension: { '.js': '.cjs' },
    bundle: true,
    platform: 'node',
    jsx: 'automatic',
    logLevel: 'silent',
  });
  const page = join(shop.folder, 'built', 'page.cjs');
  return {
    html: execFileSync(process.execPath, [page], { encoding: 'utf8' }),
    css: shop.read('built/page.css'),
  };
}

const identity = { id: 'P6-ui', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(
  identity,
  'UI pieces: one component, published once and used by any app',
  async (experiment) => {
    await experiment.check(
      { name: 'new React, Vue and JavaScript pieces are valid', operations: [] },
      async () => {
        const fresh = new Project('fresh');
        for (const framework of ['react', 'vue', 'javascript'])
          await fresh.must('create', `new-${framework}`, '--framework', framework);
        const answer = await fresh.must('validate').finally(() => {
          fresh.remove();
        });
        return answer.replaceAll(/\s+/g, ' ');
      },
    );
    await experiment.check(
      {
        name: 'code that would break or leak in another app is caught before publishing',
        operations: [],
        limit: 60_000,
      },
      async () => {
        const stripe = ['sk', 'live', 'a'.repeat(24)].join('_');
        const cases = {
          UI_SECRET: `export const key = '${stripe}';`,
          UI_ENV_ACCESS: 'export const token = process.env.TOKEN;',
          UI_IMPORT_NODE: "import fs from 'node:fs'; export const files = fs;",
          UI_IMPORT_UNDECLARED: "import { map } from 'lodash'; export const each = map;",
          UI_IMPORT_OUTSIDE: "import { key } from '../../../secrets'; export const value = key;",
          UI_IMPORT_ABSOLUTE: "import code from 'https://example.com/code.js'; export const value = code;",
          UI_DYNAMIC_IMPORT: 'export const load = (name: string) => import(name);',
        };
        const missed: string[] = [];
        for (const [expected, code] of Object.entries(cases))
          if ((await problemsIn(code)) !== expected) missed.push(expected);
        expectClaim(missed.length === 0, `missed: ${missed.join(', ')}`);
        return Object.keys(cases).join(', ');
      },
    );
    await experiment.check(
      { name: 'a Ductape access key in the source is caught before publishing', operations: [] },
      async () => {
        const problems = await problemsIn(`export const accessKey = '${fakeAccessKey()}';`);
        expectClaim(problems === 'UI_SECRET', problems || 'accepted as valid');
        return problems;
      },
    );
    await experiment.check(
      { name: '--typecheck works with the current TypeScript (6)', operations: [], limit: 60_000 },
      async () => {
        author.author(TOKENS, tokens('1.0.0'));
        const answer = await author.run('validate', TOKENS, '--typecheck');
        expectClaim(answer.isDone, answer.text.replaceAll(/\s+/g, ' ').slice(0, 200));
        return 'ok';
      },
    );
    await experiment.check(
      {
        name: 'pieces are published, and publishing the same content again changes nothing',
        operations: [],
        limit: 60_000,
      },
      async () => {
        for (const version of ['1.0.0', '1.1.0']) {
          author.author(TOKENS, tokens(version));
          author.author(PRICE, price(version));
          await author.must('publish', TOKENS);
          await author.must('publish', PRICE);
        }
        const again = await author.must('publish', PRICE);
        const listed = await author.must('list', '--search', 'showtape');
        expectClaim(again.includes('nothing changed'), again);
        expectClaim(listed.includes(PRICE) && listed.includes(TOKENS), listed);
        return 'published, listed, and unchanged the second time';
      },
    );
    await experiment.check(
      { name: 'a published version can never be replaced with something else', operations: [] },
      async () => {
        author.author(TOKENS, tokens('1.0.0', '#000000'));
        const { isDone, text } = await author.run('publish', TOKENS);
        expectClaim(!isDone && text.includes('UI_VERSION_EXISTS'), text);
        return 'UI_VERSION_EXISTS';
      },
    );
    await experiment.check(
      { name: 'a piece is not added to an app without the packages it needs', operations: [] },
      async () => {
        const bare = new Project('bare');
        rmSync(join(bare.folder, 'node_modules'), { recursive: true, force: true });
        bare.write('node_modules/react/package.json', JSON.stringify({ name: 'react', version: '17.0.2' }));
        const { isDone, text } = await bare.run('add', PRICE);
        bare.remove();
        expectClaim(!isDone && text.includes('UI_PEER_VERSION'), text);
        return 'React 17: UI_PEER_VERSION, nothing added';
      },
    );
    await experiment.check(
      { name: 'adding a component also adds the tokens it uses, at the exact version', operations: [] },
      async () => {
        await shop.must('add', `${PRICE}@1.0.0`);
        const { pieces } = JSON.parse(shop.read('ductape/ui.lock.json')) as {
          pieces: Record<string, { version: string } | undefined>;
        };
        const seen = [PRICE, TOKENS].map((name) => `${name}@${pieces[name]?.version ?? 'none'}`).join(', ');
        expectClaim(seen === `${PRICE}@1.0.0, ${TOKENS}@1.0.0`, seen);
        await shop.must('verify');
        return seen;
      },
    );
    await experiment.check(
      { name: 'an app builds with the component and shows it in the shared colour', operations: [] },
      async () => {
        const { html, css } = await buildShop();
        const accent = accentOf('1.0.0');
        expectClaim(
          html.includes('₦4,500') && html.includes(accent) && css.includes(accent),
          `${html} ${css}`,
        );
        return html.trim();
      },
    );
    await experiment.check(
      { name: 'updating the component gives the app the new colour', operations: [] },
      async () => {
        await shop.must('update', PRICE);
        const { html, css } = await buildShop();
        const accent = accentOf('1.1.0');
        expectClaim(html.includes(accent) && css.includes(accent), `${html} ${css}`);
        return html.trim();
      },
    );
    await experiment.check(
      { name: 'an edited piece fails verification, and install restores it', operations: [] },
      async () => {
        const original = shop.read(INSTALLED);
        shop.write(INSTALLED, `${original}// edited\n`);
        const edited = await shop.run('verify');
        const offline = await shop.run('install', '--offline');
        await shop.must('install');
        const isRestored = shop.read(INSTALLED) === original;
        expectClaim(!edited.isDone && !offline.isDone && isRestored, edited.text);
        await shop.must('verify');
        return 'caught, then restored to the published source';
      },
    );
    await experiment.check(
      { name: 'install refuses an artifact that differs from the lockfile', operations: [] },
      async () => {
        const lock = shop.read('ductape/ui.lock.json');
        shop.write('ductape/ui.lock.json', lock.replace(/sha256:\w{8}/, 'sha256:00000000'));
        const { isDone, text } = await shop.run('install');
        shop.write('ductape/ui.lock.json', lock);
        expectClaim(!isDone && text.includes('UI_PACK_INTEGRITY'), text);
        return 'UI_PACK_INTEGRITY';
      },
    );
    await experiment.check(
      { name: 'pieces still verify after a git checkout with Windows line endings', operations: [] },
      async () => {
        shop.git('add', 'package.json', 'ductape');
        shop.git('commit', '--quiet', '--message', 'Add the price');
        rmSync(join(shop.folder, 'ductape', 'ui', 'installed'), { recursive: true });
        shop.git('checkout', '--', '.');
        const { isDone, text } = await shop.run('verify');
        await shop.must('install');
        expectClaim(isDone, text.replaceAll(/sha256:\w+/g, '...').slice(0, 200));
        return 'verified';
      },
    );
    await experiment.check(
      { name: 'check says whether the product has the actions a piece needs', operations: [] },
      async () => {
        const ask = async (env: string): Promise<Answer> =>
          shop.run('check', PRICE, '--product', settings.product, '--env', env);
        const [real, unknown] = [await ask(settings.env), await ask('nowhere')];
        expectClaim(real.isDone && !unknown.isDone, `${real.text}; ${unknown.text}`);
        return 'the charge action is found in dev, and missing in an unknown environment';
      },
    );
    await experiment.check(
      { name: 'a deprecated version warns, and latest stops choosing it', operations: [], limit: 60_000 },
      async () => {
        const version = `${PRICE}@1.1.0`;
        await author.must('deprecate', version, '--reason', 'ShowTape test', '--replacement', '1.0.0');
        try {
          const latest = await author.must('inspect', `${PRICE}@latest`);
          const other = new Project('other', { react: '^19' });
          const added = await other.must('add', version);
          other.remove();
          expectClaim(latest.startsWith(`${PRICE}@1.0.0`), latest.slice(0, 80));
          expectClaim(added.includes('is deprecated: ShowTape test'), added);
        } finally {
          await author.must('undeprecate', version);
        }
        return 'latest is 1.0.0; adding 1.1.0 warns with the reason';
      },
    );
    await experiment.check(
      { name: 'removing a component also removes what only it used', operations: [] },
      async () => {
        const used = await shop.run('remove', TOKENS);
        await shop.must('remove', PRICE);
        const left = shop.read('package.json').includes('#ui/');
        expectClaim(
          !used.isDone && !left,
          `tokens removable: ${String(used.isDone)}; imports left: ${String(left)}`,
        );
        return 'tokens kept while used, then both gone';
      },
    );
    author.remove();
    shop.remove();
  },
);

/** Random text shaped like an access key: 32 hexadecimal digits, a colon, and base64. */
function fakeAccessKey(): string {
  return `${randomBytes(16).toString('hex')}:${randomBytes(144).toString('base64')}`;
}
