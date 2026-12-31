import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Every item the experiment creates starts with this, so its own clean-up touches nothing else. */
export const PREFIX = 'showtape_work';

/** An empty git repository linked to nothing, for the test agents to work in. */
export function createRepository(): string {
  const folder = mkdtempSync(join(tmpdir(), 'showtape-work-'));
  execFileSync('git', ['init', '--quiet'], { cwd: folder });
  mkdirSync(join(folder, 'src'));
  writeFileSync(join(folder, 'src', 'checkout.ts'), 'export {};\n');
  return folder;
}
