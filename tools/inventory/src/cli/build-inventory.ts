import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { buildCoverageMatrix } from '../matrix/coverage-matrix.js';
import { renderMatrixMarkdown } from '../matrix/matrix-markdown.js';
import type { SdkSurface } from '../surface/sdk-surface.js';
import { readTypeScriptSurface } from '../surface/typescript-surface-reader.js';

/**
 * Builds the coverage matrix from the installed SDKs and writes it to docs/coverage/:
 *   inventory.typescript.json, inventory.dotnet.json  raw public surfaces
 *   matrix.json                                         one row per capability and operation
 *   MATRIX.md                                           the summary table
 *   ductape-catalogue.json                              Ductape's own capability catalogue, for comparison
 *
 * Usage: `npm run inventory` (needs the .NET SDK and, for the catalogue, the Ductape CLI).
 */
const repositoryRoot = resolve(import.meta.dirname, '../../../..');
const coverageFolder = join(repositoryRoot, 'docs', 'coverage');
mkdirSync(coverageFolder, { recursive: true });

const sdkPackageRoot = dirname(createRequire(import.meta.url).resolve('@ductape/sdk/package.json'));
const typescript = readTypeScriptSurface(sdkPackageRoot);
writeJson('inventory.typescript.json', typescript);
console.log(
  `${typescript.package} ${typescript.version}: ${String(typescript.methods.length)} public methods`,
);

const dotnetInventory = join(coverageFolder, 'inventory.dotnet.json');
run('dotnet', [
  'run',
  '--project',
  join(repositoryRoot, 'dotnet/tools/ShowTape.Inventory'),
  '--',
  dotnetInventory,
]);
const dotnet = JSON.parse(readFileSync(dotnetInventory, 'utf8')) as SdkSurface;

const rows = buildCoverageMatrix(typescript, dotnet);
writeJson('matrix.json', { typescript: typescript.version, dotnet: dotnet.version, rows });
writeFileSync(join(coverageFolder, 'MATRIX.md'), renderMatrixMarkdown(rows, [typescript, dotnet]));
console.log(`matrix: ${String(rows.length)} operations`);

const catalogue = spawnSync('ductape', ['migration-capabilities', '--json'], {
  encoding: 'utf8',
  shell: true,
});
if (catalogue.status === 0) writeFileSync(join(coverageFolder, 'ductape-catalogue.json'), catalogue.stdout);
console.log(
  catalogue.status === 0 ? 'ductape catalogue recorded' : 'ductape CLI not available; catalogue skipped',
);

function writeJson(fileName: string, value: unknown): void {
  writeFileSync(join(coverageFolder, fileName), `${JSON.stringify(value, null, 2)}\n`);
}

function run(command: string, args: readonly string[]): void {
  const result = spawnSync(command, args, { stdio: 'inherit' });
  if (result.status !== 0)
    throw new Error(`${command} ${args.join(' ')} failed with exit code ${String(result.status)}`);
}
