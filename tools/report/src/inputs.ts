/** One tested claim, as saved in `docs/results`. */
export interface SavedCheck {
  readonly name: string;
  readonly operations: readonly string[];
  readonly verdict: 'pass' | 'fail' | 'blocked';
  readonly evidence: string;
}

/** One run of one experiment through one SDK. */
export interface SavedReport {
  readonly id: string;
  readonly title: string;
  readonly sdk: 'typescript' | 'dotnet' | 'cli';
  readonly sdkVersion: string;
  readonly checks: readonly SavedCheck[];
  /** Failed security checks, left out of the public results. */
  readonly withheld?: number;
}

/** One operation of the coverage matrix. */
export interface MatrixOperation {
  readonly capability: string;
  readonly operation: string;
}

/** One issue filed with Ductape. */
export interface FiledIssue {
  readonly number: number;
  readonly severity: 'high' | 'medium' | 'low';
  readonly sdk: string;
  readonly title: string;
}

/** Everything the report is made from. */
export interface ReportInputs {
  readonly reports: readonly SavedReport[];
  readonly operations: readonly MatrixOperation[];
  readonly issues: readonly FiledIssue[];
}
