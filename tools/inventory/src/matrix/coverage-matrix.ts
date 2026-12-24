import type { PublicMethod } from '../surface/public-method.js';
import type { SdkSurface } from '../surface/sdk-surface.js';
import { capabilityOf } from './capability.js';
import type { MatrixRow, SdkCell } from './matrix-row.js';
import { methodKey } from './method-key.js';

type LocationIndex = ReadonlyMap<string, readonly string[]>;

/**
 * Builds the coverage matrix: one row per capability and operation that either SDK exposes,
 * with a cell per SDK. Internal plumbing is left out. Rows are sorted, so the JSON diffs cleanly
 * between SDK versions.
 *
 * @param typescript - The TypeScript SDK's surface.
 * @param dotnet - The .NET SDK's surface.
 * @returns The rows, sorted by capability then operation.
 */
export function buildCoverageMatrix(typescript: SdkSurface, dotnet: SdkSurface): MatrixRow[] {
  const typescriptIndex = indexByOperation(typescript.methods);
  const dotnetIndex = indexByOperation(dotnet.methods);
  const keys = [...new Set([...typescriptIndex.keys(), ...dotnetIndex.keys()])].sort();
  return keys.map((key) => toRow(key, typescriptIndex, dotnetIndex));
}

function indexByOperation(methods: readonly PublicMethod[]): LocationIndex {
  const index = new Map<string, string[]>();
  methods
    .filter((method) => capabilityOf(method.namespace) !== 'internal')
    .forEach((method) => {
      const key = `${capabilityOf(method.namespace)}|${methodKey(method.methodName)}`;
      const locations = index.get(key) ?? [];
      index.set(key, [...new Set([...locations, `${method.typeName}.${method.methodName}`])].sort());
    });
  return index;
}

function toRow(key: string, typescript: LocationIndex, dotnet: LocationIndex): MatrixRow {
  const [capability, operation] = key.split('|') as [MatrixRow['capability'], string];
  return {
    capability,
    operation,
    typescript: cell(typescript.get(key)),
    dotnet: cell(dotnet.get(key)),
    experiments: [],
  };
}

function cell(locations: readonly string[] | undefined): SdkCell {
  if (locations === undefined) return { exposed: false, locations: [], result: 'not-exposed' };
  return { exposed: true, locations, result: 'untested' };
}
