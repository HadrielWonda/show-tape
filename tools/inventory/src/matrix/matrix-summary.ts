import { CAPABILITIES, type Capability } from './capability.js';
import type { MatrixRow } from './matrix-row.js';

/** Per-capability counts for the summary table. */
export interface CapabilitySummary {
  readonly capability: Capability;
  readonly operations: number;
  readonly typescriptOnly: number;
  readonly dotnetOnly: number;
  readonly both: number;
}

/**
 * Counts, per capability, which operations each SDK exposes. Capabilities with no operations
 * in either SDK still appear, with zeros, so a missing capability is visible rather than absent.
 *
 * @param rows - The matrix rows.
 * @returns One summary per public capability, in catalogue order.
 */
export function summariseByCapability(rows: readonly MatrixRow[]): CapabilitySummary[] {
  return CAPABILITIES.filter((capability) => capability !== 'internal').map((capability) => {
    const own = rows.filter((row) => row.capability === capability);
    return {
      capability,
      operations: own.length,
      typescriptOnly: own.filter((row) => row.typescript.exposed && !row.dotnet.exposed).length,
      dotnetOnly: own.filter((row) => row.dotnet.exposed && !row.typescript.exposed).length,
      both: own.filter((row) => row.typescript.exposed && row.dotnet.exposed).length,
    };
  });
}
