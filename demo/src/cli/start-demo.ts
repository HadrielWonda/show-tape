import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { connect } from 'node:net';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { quietly } from '@showtape/harness';
import { createDuctapeClient, loadLocalEnvironment, readDuctapeSettings } from '@showtape/platform';
import { createDatabases } from '../stage/create-databases.js';

/**
 * Starts the whole demo with one command: `npm run demo`.
 *
 * The first time in a new workspace it also creates the databases, the product's environments and the
 * connections. After that it starts the live demos and the website, and stops both on Ctrl+C.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WEB = join(ROOT, 'web');
const PORTS = [3100, 4101, 4103, 4104, 4108, 4110];
const NEEDED = ['DUCTAPE_ACCESS_KEY', 'DUCTAPE_PRODUCT', 'DUCTAPE_ENV', 'DATABASE_URL', 'REDIS_URL'];
const NEXT = createRequire(join(WEB, 'package.json')).resolve('next/dist/bin/next');

loadLocalEnvironment(ROOT);
// Signs the stand-in provider's messages to the shop; any text works, as long as both sides have it.
process.env.PAYSTACK_SECRET_KEY ||= 'sk_test_mock';

const missing = NEEDED.filter((name) => (process.env[name] ?? '').trim() === '');
if (missing.length > 0)
  stop(`Fill in ${missing.join(', ')} in .env.local first. docs/BYO-KEYS.md says where each one comes from.`);
const busy = await busyPorts();
if (busy.length > 0) stop(`Port ${busy.join(', ')} is in use. Is the demo already running?`);

if (!(await isSetUp())) await setUp();
if (!isBuilt()) {
  console.log('Building the website. This takes a few minutes, but only the first time and after a change.');
  await finish(start([NEXT, 'build', '--webpack'], WEB, true), 'The website did not build');
}
console.log('Starting the demos.');
const demos = start(['--no-warnings', '--import', 'tsx', join(ROOT, 'demo/src/cli/run-demos.ts')], ROOT);
const website = start([NEXT, 'start', '--hostname', '127.0.0.1', '--port', '3100'], WEB, true);
for (const child of [demos, website])
  child.on('exit', () => {
    demos.kill();
    website.kill();
    process.exit(1);
  });
while (!(await isListening(3100)) || !(await isListening(4110)))
  await new Promise((resolve) => setTimeout(resolve, 250));
console.log('\n  ShowTape is open at http://127.0.0.1:3100   (Ctrl+C stops it)\n');

/** Whether this workspace already has ShowTape's database connection, which is the last thing set up. */
async function isSetUp(): Promise<boolean> {
  const settings = readDuctapeSettings();
  const client = createDuctapeClient(settings, { runtimeSync: false });
  return quietly(async () => {
    const database: unknown = await client.databases
      .fetch(settings.product, 'showtape_postgres')
      .catch(() => null);
    return Boolean(database);
  });
}

/** Whether the built website is newer than everything it is made from. */
function isBuilt(): boolean {
  const build = join(WEB, '.next', 'BUILD_ID');
  if (!existsSync(build)) return false;
  const sources = readdirSync(join(WEB, 'src'), { recursive: true, encoding: 'utf8' });
  const files = [...sources.map((file) => join(WEB, 'src', file)), join(WEB, 'next.config.ts')];
  const changed = [...files, join(ROOT, 'package-lock.json')].map((file) => statSync(file).mtimeMs);
  return Math.max(...changed) < statSync(build).mtimeMs;
}

async function setUp(): Promise<void> {
  console.log('First run in this workspace: setting it up.');
  await createDatabases(process.env.DATABASE_URL_UNPOOLED || (process.env.DATABASE_URL ?? ''));
  for (const script of ['setup-product', 'setup-resources']) {
    const file = join(ROOT, 'ts/platform/src/cli', `${script}.ts`);
    await finish(start(['--import', 'tsx', file], ROOT), `${script} failed`);
  }
}

function start(options: readonly string[], cwd: string, isQuiet = false): ChildProcess {
  return spawn(process.execPath, options, {
    cwd,
    stdio: ['ignore', isQuiet ? 'ignore' : 'inherit', 'inherit'],
  });
}

async function finish(child: ChildProcess, complaint: string): Promise<void> {
  const code = await new Promise<number | null>((resolve) => child.once('exit', resolve));
  if (code !== 0) stop(complaint);
}

async function busyPorts(): Promise<readonly number[]> {
  const states = await Promise.all(PORTS.map(isListening));
  return PORTS.filter((_, index) => states[index]);
}

async function isListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect(port, '127.0.0.1');
    const finishWith = (isOpen: boolean) => (): void => {
      socket.destroy();
      resolve(isOpen);
    };
    socket.once('connect', finishWith(true)).once('error', finishWith(false));
  });
}

function stop(reason: string): never {
  console.error(`\n${reason}\n`);
  process.exit(1);
}
