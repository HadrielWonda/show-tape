// Starts Ductape's MCP server, unchanged, with two additions:
// 1. The publishable key is read from ShowTape's .env.local, so it is not copied into this folder.
// 2. On Windows, @ductape/mcp 0.6.1 cannot start the CLI that npm installed (it runs `ductape`, but
//    npm creates `ductape.cmd`). Calls to `ductape` are sent to the same CLI's JavaScript file.
const child = require('node:child_process');
const { readFileSync } = require('node:fs');
const { syncBuiltinESMExports } = require('node:module');
const path = require('node:path');
const { parseEnv } = require('node:util');
const { envFile } = require('./settings.json');

process.env.DUCTAPE_PUBLISHABLE_KEY = parseEnv(readFileSync(envFile, 'utf8')).DUCTAPE_PUBLISHABLE_KEY;

if (process.platform === 'win32') {
  const cli = path.join(process.env.APPDATA, 'npm/node_modules/@ductape/cli/dist/index.js');
  const original = child.execFileSync;
  child.execFileSync = (file, args, options) =>
    file === 'ductape' ? original(process.execPath, [cli, ...args], options) : original(file, args, options);
  syncBuiltinESMExports();
}

import('./node_modules/@ductape/mcp/dist/index.js');
