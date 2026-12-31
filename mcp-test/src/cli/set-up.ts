import { execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLocalEnvironment } from '@showtape/platform';
import { fillBrief, serverConfig, SESSIONS } from '../session-files.js';

/**
 * Creates the folders the MCP tests run in. Usage: `npm run mcp-test [-- <folder>]`
 *
 * They go outside this repository, next to it by default, because the agents being tested must not
 * see the plan or the marking guide. No key is copied: the scripts read `.env.local` when they run.
 */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const FILES = join(ROOT, 'mcp-test', 'files');
const NEEDED = ['DUCTAPE_ACCESS_KEY', 'DUCTAPE_PUBLISHABLE_KEY', 'DUCTAPE_PRODUCT', 'REDIS_URL'];
const target = resolve(ROOT, process.argv[2] ?? '../ductape-mcp-test');

const envFile = loadLocalEnvironment(ROOT);
const missing = NEEDED.filter((name) => (process.env[name] ?? '').trim() === '');
if (envFile === undefined || missing.length > 0) stop(`Fill in ${missing.join(', ')} in .env.local first.`);
if (!isAbsolute(relative(ROOT, target)) && !relative(ROOT, target).startsWith('..'))
  stop('Choose a folder outside this repository, so the agents cannot read the marking guide.');
if (existsSync(target)) stop(`${target} already exists. Move it away first, or name another folder.`);

const server = join(target, 'mcp');
cpSync(join(FILES, 'mcp'), server, { recursive: true });
writeFileSync(join(server, 'settings.json'), `${JSON.stringify({ envFile }, null, 2)}\n`);

for (const { agent, brief } of SESSIONS) {
  const folder = join(target, `${agent}-${brief}`);
  const [file, config] = serverConfig(agent, join(server, 'start-mcp.cjs'), folder);
  mkdirSync(dirname(join(folder, file)), { recursive: true });
  writeFileSync(join(folder, file), config);
  const template = readFileSync(join(FILES, 'briefs', `${brief}.md`), 'utf8');
  writeFileSync(join(folder, 'BRIEF.md'), fillBrief(template, agent, process.env.DUCTAPE_PRODUCT ?? ''));
  if (brief === 'billing') cpSync(join(FILES, 'run.cjs'), join(folder, 'run.cjs'));
}
execSync('npm install --no-audit --no-fund', { cwd: server, stdio: 'inherit' });
console.log(`\nReady in ${target}. docs/MCP-TEST.md says how to run and mark each session.\n`);

function stop(reason: string): never {
  console.error(`\n${reason}\n`);
  process.exit(1);
}
