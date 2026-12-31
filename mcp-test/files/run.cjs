// Runs Node with the Ductape settings in the environment, without writing them to this folder.
// Usage: node run.cjs --import tsx src/some-script.ts
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');
const { parseEnv } = require('node:util');
const { envFile } = require('../mcp/settings.json');

const all = parseEnv(readFileSync(envFile, 'utf8'));
const env = { ...process.env, DUCTAPE_REDIS_URL: all.REDIS_URL, DUCTAPE_ENV: 'dev' };
for (const name of ['DUCTAPE_ACCESS_KEY', 'DUCTAPE_PUBLISHABLE_KEY', 'DUCTAPE_PRODUCT'])
  env[name] = all[name];
process.exitCode = spawnSync(process.execPath, process.argv.slice(2), { env, stdio: 'inherit' }).status ?? 1;
