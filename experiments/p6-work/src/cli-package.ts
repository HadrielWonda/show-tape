import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/** The folder of the globally installed `@ductape/cli`. */
export const CLI_FOLDER = findCli();

/** Its version, so every result says what it was measured on. */
export const CLI_VERSION = (
  JSON.parse(readFileSync(join(CLI_FOLDER, 'package.json'), 'utf8')) as { version: string }
).version;

function findCli(): string {
  const root = execFileSync('npm root --global', { encoding: 'utf8', shell: true }).trim();
  const folder = join(root, '@ductape', 'cli');
  if (!existsSync(folder)) throw new Error('Install the Ductape CLI first: npm install -g @ductape/cli');
  return folder;
}
