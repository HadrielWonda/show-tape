import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { config } from 'dotenv';

/** The git-ignored file every ShowTape secret lives in, at the repository root. */
const LOCAL_ENVIRONMENT_FILE = '.env.local';

/**
 * Loads `.env.local` from the repository root into `process.env`, without overriding values
 * that are already set (so CI and shells win over the file). Safe to call more than once.
 *
 * @param startFolder - Where to start looking upwards for the repository root.
 * @returns The file that was loaded, or `undefined` when there is none (CI, for example).
 */
export function loadLocalEnvironment(startFolder: string = process.cwd()): string | undefined {
  const file = findUpwards(startFolder);
  if (file === undefined) return undefined;
  config({ path: file, quiet: true });
  return file;
}

function findUpwards(folder: string): string | undefined {
  const candidate = join(folder, LOCAL_ENVIRONMENT_FILE);
  if (existsSync(candidate)) return candidate;
  const parent = dirname(folder);
  return parent === folder ? undefined : findUpwards(parent);
}
