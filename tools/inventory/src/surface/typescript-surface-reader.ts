import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import { readDeclarationMethods } from './declaration-methods.js';
import type { SdkSurface } from './sdk-surface.js';

/**
 * Reads the TypeScript SDK's public surface from its installed declaration files.
 *
 * @param packageRoot - The installed package folder, containing `package.json` and `dist/`.
 * @returns Every public method of every exported class and interface under `dist/`.
 */
export function readTypeScriptSurface(packageRoot: string): SdkSurface {
  const manifest = JSON.parse(readFileSync(join(packageRoot, 'package.json'), 'utf8')) as {
    name: string;
    version: string;
  };
  const distribution = join(packageRoot, 'dist');
  const methods = declarationFiles(distribution).flatMap((file) =>
    readDeclarationMethods(file, readFileSync(file, 'utf8'), namespaceOf(distribution, file)),
  );
  return { sdk: 'typescript', package: manifest.name, version: manifest.version, methods };
}

function declarationFiles(folder: string): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((path) => path.endsWith('.d.ts'))
    .map((path) => join(folder, path))
    .sort();
}

function namespaceOf(distribution: string, file: string): string {
  const folder = relative(distribution, dirname(file)).split(sep).join('/');
  return folder === '' ? '(root)' : folder;
}
