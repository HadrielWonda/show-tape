import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { runExperiment, settings } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from '@showtape/p6-work/cli-package';
import { brief, LinkedFolder } from './linked-folder.js';

/** P6-generate: payloads and code made for the product's own resources. It changes nothing in Ductape. */
const LIMIT = 120_000;
const TSC = join(dirname(createRequire(import.meta.url).resolve('typescript/package.json')), 'bin', 'tsc');
const workspace = settings.product.split(':')[0] ?? '';
const ACTION = { access_tag: `${workspace}:showtape_paystack`, action_tag: 'charge' };
const TABLE = { database_tag: 'showtape_postgres', table: 'showtape_store_orders' };
const COMPILER = {
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  module: 'nodenext',
  target: 'es2022',
  types: ['node'],
};
const SNIPPETS = [
  ['action', 'run', ACTION],
  ['database', 'find', TABLE],
  ['database', 'insert', TABLE],
  ['session', 'start', {}],
  ['cache', 'get', {}],
  ['quota', 'run', {}],
  ['fallback', 'run', {}],
  ['healthcheck', 'run', {}],
] as const;

const folder = await LinkedFolder.open('generate');
/** Writes a snippet to a file, and returns what it holds. */
async function snippet(language: string, file: string, request: (typeof SNIPPETS)[number]): Promise<string> {
  const [family, method, targets] = request;
  folder.write(`${file}.json`, targets);
  const options = ['--language', language, '--file', `${file}.json`, '--out', file];
  await folder.must('generate', 'snippet', family, method, ...options);
  return folder.contentOf(file);
}

const identity = { id: 'P6-generate', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(identity, 'Code generation: payloads and snippets', async (experiment) => {
  await experiment.check(
    { name: 'a payload names the real product, environment and action', operations: [], limit: LIMIT },
    async () => {
      folder.write('action.json', ACTION);
      const made = await folder.must('generate', 'payload', 'action', 'run', '--file', 'action.json');
      const isRight = [settings.product, ACTION.access_tag, ACTION.action_tag].every((tag) =>
        made.includes(tag),
      );
      expectClaim(isRight, brief(made));
      return 'product, environment, app and action';
    },
  );
  await experiment.check(
    {
      name: 'the target names that the docs and the MCP server use work in the CLI',
      operations: [],
      limit: LIMIT,
    },
    async () => {
      folder.write('docs.json', { app: ACTION.access_tag, action: ACTION.action_tag });
      const { isDone, text } = await folder.run(
        'generate',
        'payload',
        'action',
        'run',
        '--file',
        'docs.json',
      );
      expectClaim(isDone, `with { app, action }: ${brief(text)}`);
      return 'accepted';
    },
  );
  await experiment.check(
    { name: 'a refused request says what is missing', operations: [], limit: LIMIT },
    async () => {
      const { text } = await folder.run('generate', 'payload', 'action', 'run');
      expectClaim(text.includes('access_tag'), brief(text));
      return brief(text);
    },
  );
  await experiment.check(
    { name: 'TypeScript snippets compile against the SDK', operations: [], limit: 240_000 },
    async () => {
      const files = SNIPPETS.map(([family, method]) => `${family}-${method}.ts`);
      for (const [index, request] of SNIPPETS.entries())
        await snippet('typescript', files[index] ?? '', request);
      folder.write('tsconfig.json', { compilerOptions: COMPILER, files });
      const { text } = await folder.execute(TSC, '--project', 'tsconfig.json', '--pretty', 'false');
      const broken = files.filter((file) => text.includes(file));
      const first = text.split('\n').find((line) => line.includes('error')) ?? text;
      expectClaim(
        text === '',
        `${String(broken.length)} of ${String(files.length)} do not compile; ${brief(first)}`,
      );
      return `${String(files.length)} compile`;
    },
  );
  await experiment.check(
    { name: 'a snippet can be made for a feature', operations: [], limit: LIMIT },
    async () => {
      const answers = await Promise.all(
        ['feature', 'features', 'workflow'].map(async (family) =>
          folder.run('generate', 'snippet', family, 'run', '--language', 'typescript'),
        ),
      );
      const isRefusedAsAFamily = answers.every(({ text }) => /Unsupported|\(400\)/.test(text));
      expectClaim(!isRefusedAsAFamily, answers.map(({ text }) => brief(text)).join('; '));
      return 'the family is accepted';
    },
  );
  await experiment.check(
    { name: 'C# and Go snippets call the SDK', operations: [], limit: LIMIT },
    async () => {
      const made = {
        'C#': await snippet('dotnet', 'action.cs', SNIPPETS[0]),
        Go: await snippet('go', 'action.go', SNIPPETS[0]),
      };
      const empty = Object.entries(made).filter(([, code]) => !/^[^/\n]*actions?\.run\(/im.test(code));
      expectClaim(empty.length === 0, `only comments: ${empty.map(([language]) => language).join(', ')}`);
      return 'both';
    },
  );
  await experiment.check(
    { name: 'snippets leave out the ids and key of whoever made them', operations: [], limit: LIMIT },
    async () => {
      const made = [
        await snippet('dotnet', 'action.cs', SNIPPETS[0]),
        await snippet('go', 'action.go', SNIPPETS[0]),
      ].join('\n');
      const found = ['user_id', 'public_key'].filter((name) => made.includes(`"${name}"`));
      expectClaim(found.length === 0, `in the C# and Go files: ${found.join(', ')}`);
      return 'left out';
    },
  );
  folder.remove();
});
