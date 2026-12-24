import type { Capability } from './capability.js';

/** What the matrix knows about one operation in one SDK. */
export interface SdkCell {
  /** Whether the installed package exposes it at all. */
  readonly exposed: boolean;
  /** `Type.method` names that expose it, so a reader can find it. */
  readonly locations: readonly string[];
  /** The test result, filled in by experiments; `untested` until one runs. */
  readonly result: 'untested' | 'pass' | `fail #${number}` | 'not-exposed';
}

/** One operation of one capability, compared across both SDKs. */
export interface MatrixRow {
  readonly capability: Capability;
  readonly operation: string;
  readonly typescript: SdkCell;
  readonly dotnet: SdkCell;
  /** Experiment ids that exercise this operation. */
  readonly experiments: readonly string[];
}
