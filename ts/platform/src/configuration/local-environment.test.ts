import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadLocalEnvironment } from './local-environment.js';

const VARIABLE = 'SHOWTAPE_LOCAL_ENVIRONMENT_TEST';
let root = '';

function repositoryWith(contents: string): string {
  root = mkdtempSync(join(tmpdir(), 'showtape-env-'));
  writeFileSync(join(root, '.env.local'), contents);
  const nested = join(root, 'ts', 'platform');
  mkdirSync(nested, { recursive: true });
  return nested;
}

afterEach(() => {
  delete process.env.SHOWTAPE_LOCAL_ENVIRONMENT_TEST;
  if (root !== '') rmSync(root, { recursive: true, force: true });
  root = '';
});

describe('loadLocalEnvironment', () => {
  it('finds .env.local in a parent folder and loads it', () => {
    const nested = repositoryWith(`${VARIABLE}=loaded\n`);

    expect(loadLocalEnvironment(nested)).toBe(join(root, '.env.local'));
    expect(process.env[VARIABLE]).toBe('loaded');
  });

  it('never overrides a value the shell already set', () => {
    const nested = repositoryWith(`${VARIABLE}=from-file\n`);
    process.env[VARIABLE] = 'from-shell';

    loadLocalEnvironment(nested);

    expect(process.env[VARIABLE]).toBe('from-shell');
  });

  it('returns undefined when no folder up to the root has the file', () => {
    root = mkdtempSync(join(tmpdir(), 'showtape-empty-'));
    const found = loadLocalEnvironment(root);

    expect(found === undefined || !found.startsWith(root)).toBe(true);
  });

  it('starts from the working folder by default', () => {
    expect(loadLocalEnvironment()).toMatch(/\.env\.local$/);
  });
});
