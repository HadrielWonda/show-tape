import { randomBytes } from 'node:crypto';
import { runExperiment, settings } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from '@showtape/p6-work/cli-package';
import { brief, LinkedFolder } from './linked-folder.js';
import { collection, get, post } from './postman.js';

/** P6-imports: a Postman collection becomes an app, and a made-up .env file becomes workspace secrets. */
const LIMIT = 120_000;
const NAME = 'showtape_postman';
const APP = `${settings.product.split(':')[0] ?? ''}:${NAME}`;
const PREFIX = 'SHOWTAPE_SCAN_';
interface Action {
  readonly tag: string;
  readonly method: string;
  readonly resource: string;
  readonly body?: { readonly sample?: string };
}
interface Variable {
  readonly name: string;
  readonly decision: string;
}

const folder = await LinkedFolder.open('imports');
const importFile = async (requests: readonly object[], ...options: readonly string[]): Promise<string> => {
  folder.write('collection.json', collection(NAME, requests));
  const file = ['collection.json', '--type', 'postman', '--version', '1.0.0'];
  return folder.must('apps', 'import', ...file, ...options);
};
const actions = async (): Promise<readonly Action[]> =>
  (await folder.read('apps', 'actions', 'list', '--app', APP)) as Action[];
const scan = async (...options: readonly string[]): Promise<Readonly<Record<string, string>>> => {
  const args = ['--prefix', PREFIX, '--env', settings.env, ...options];
  const { variables } = (await folder.read('secrets-scan-env', ...args)) as { variables: Variable[] };
  return Object.fromEntries(variables.map(({ name, decision }) => [name, decision]));
};
const secretKeys = async (): Promise<readonly string[]> =>
  ((await folder.read('secrets', 'list')) as { key: string }[]).map(({ key }) => key);

const EXPECTED = {
  DB_PASSWORD: 'create',
  DATABASE_URL: 'create',
  PORT: 'config',
  NEXT_PUBLIC_API_KEY: 'config',
  SMTP_PASS: 'skip',
  API_TOKEN: 'skip',
};
const SEND = post('Send a message', 'send', { to: '+234', text: 'Paid' });
const READ = get('Read a message', 'messages/:id', { full: 'true' });
const REFUND = post('Refund a message', 'refund', { id: '1' });

const identity = { id: 'P6-imports', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(identity, 'Imports: a Postman collection and a .env file', async (experiment) => {
  const { isDone: isThere } = await folder.run('apps', 'get', '--tag', APP);
  await experiment.check(
    { name: 'a Postman collection becomes an app with its actions', operations: [], limit: LIMIT },
    async () => {
      await importFile([SEND, READ], ...(isThere ? ['--app-tag', APP, '--update'] : []));
      const made = await actions();
      const seen = made.map(({ method, resource }) => `${method} ${resource}`).join(', ');
      const sample = made.find(({ method }) => method === 'POST')?.body?.sample ?? '';
      expectClaim(made.length === 2 && sample.includes('Paid'), `${seen}; body ${sample}`);
      return `${seen}, with the request body`;
    },
  );
  await experiment.check(
    { name: 'importing more requests keeps the actions the app has', operations: [], limit: LIMIT },
    async () => {
      const before = (await actions()).map(({ tag }) => tag);
      await importFile([REFUND], '--app-tag', APP, '--update');
      const after = (await actions()).map(({ tag }) => tag);
      const lost = before.filter((tag) => !after.includes(tag));
      expectClaim(lost.length === 0, `deleted: ${lost.join(', ')}; left: ${after.join(', ')}`);
      return after.join(', ');
    },
  );
  await experiment.check(
    { name: 'without --update, an app that exists is left alone', operations: [], limit: LIMIT },
    async () => {
      await importFile([SEND], '--app-tag', APP, '--update');
      await importFile([REFUND], '--app-tag', APP).catch(() => 'refused');
      const after = (await actions()).map(({ tag }) => tag).join(', ');
      expectClaim(after === 'send_a_message', `send_a_message became ${after}`);
      return after;
    },
  );
  await experiment.check(
    { name: 'a scan tells secrets from settings, and prints no value', operations: [], limit: LIMIT },
    async () => {
      const password = randomBytes(8).toString('hex');
      folder.write('.env', envFile(password));
      const decisions = await scan();
      const preview = await folder.must('secrets-scan-env', '--prefix', PREFIX);
      const isRight = Object.entries(EXPECTED).every(([name, decision]) => decisions[name] === decision);
      expectClaim(isRight, JSON.stringify(decisions));
      expectClaim(!preview.includes(password), 'the password was printed');
      return Object.entries(decisions)
        .map(([name, decision]) => `${name} ${decision}`)
        .join(', ');
    },
  );
  await experiment.check(
    { name: 'a password that contains a $ is saved too', operations: [], limit: LIMIT },
    async () => {
      folder.write('.env', "SHOP_PASSWORD='pa$$word123'\n");
      const chosen = await scan();
      const asked = await scan('--only', 'SHOP_PASSWORD');
      const seen = `by itself: ${chosen.SHOP_PASSWORD ?? ''}; with --only: ${asked.SHOP_PASSWORD ?? ''}`;
      expectClaim(chosen.SHOP_PASSWORD === 'create', seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'secrets are saved, left alone the second time, and deleted', operations: [], limit: LIMIT },
    async () => {
      const key = `${PREFIX}DB_PASSWORD`;
      folder.write('.env', `DB_PASSWORD=${randomBytes(8).toString('hex')}\n`);
      await scan('--apply');
      const isSaved = (await secretKeys()).includes(key);
      const again = await scan('--apply');
      await folder.must('secrets', 'delete', '--key', key);
      const isDeleted = !(await secretKeys()).includes(key);
      const seen = `saved ${String(isSaved)}, then ${again.DB_PASSWORD ?? ''}, deleted ${String(isDeleted)}`;
      expectClaim(isSaved && again.DB_PASSWORD === 'exists' && isDeleted, brief(seen));
      return seen;
    },
  );
  folder.remove();
});

function envFile(password: string): string {
  const url = ['postgres://shop', `${password}@example.com/shop`].join(':');
  return [
    `DB_PASSWORD=${password}`,
    `DATABASE_URL=${url}`,
    'PORT=3000',
    'NEXT_PUBLIC_API_KEY=public-by-design',
    'SMTP_PASS=changeme',
    'API_TOKEN=${DB_PASSWORD}',
  ].join('\n');
}
