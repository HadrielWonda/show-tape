import type { CheckResult } from './check-result.js';

/** The recorded outcome of one experiment on one SDK version. */
export interface ExperimentReport {
  readonly id: string;
  readonly title: string;
  readonly sdk: 'typescript' | 'dotnet' | 'cli';
  readonly sdkVersion: string;
  readonly ranAt: string;
  readonly checks: readonly CheckResult[];
  /** Failed security checks left out of a public report; their detail is reported privately. */
  readonly withheld?: number;
}
