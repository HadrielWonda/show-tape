/**
 * What a check measured: the claim held, the claim did not hold, or the check could not reach
 * the behaviour it was meant to test (which says nothing about the claim).
 */
export type Verdict = 'pass' | 'fail' | 'blocked';

/** One measured claim. Written to disk as is, by the TypeScript and the C# harness alike. */
export interface CheckResult {
  readonly name: string;
  /** Matrix operations the check really called, as `capability.operation`. */
  readonly operations: readonly string[];
  readonly verdict: Verdict;
  readonly evidence: string;
  readonly milliseconds: number;
}
