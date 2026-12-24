/** What a regression check concluded. */
export type Verdict = 'fixed' | 'still-broken' | 'inconclusive';

/** The result of re-running one issue's reproduction. */
export interface RegressionOutcome {
  readonly verdict: Verdict;
  /** Observations, in order, quoted into the report and the issue comment. */
  readonly evidence: readonly string[];
}

/** One GooseTape issue's reproduction, re-run against the current SDK. */
export interface RegressionCheck {
  readonly issue: number;
  readonly title: string;
  /** The behaviour that counts as fixed, stated before the check runs. */
  readonly passWhen: string;
  run(): Promise<RegressionOutcome>;
}

/** Builds an outcome from a condition, so checks read as "fixed when X". */
export function outcome(fixed: boolean, evidence: readonly string[]): RegressionOutcome {
  return { verdict: fixed ? 'fixed' : 'still-broken', evidence };
}
