import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CheckBlocked } from './check-blocked.js';
import type { CheckResult, Verdict } from './check-result.js';
import { ClaimFailed } from './claim-failed.js';
import { describeError } from './describe-error.js';
import type { ExperimentReport } from './experiment-report.js';
import { quietly } from './quiet-console.js';
import { redact } from './redact.js';
import { withTimeLimit } from './time-limit.js';

const DEFAULT_TIME_LIMIT_MS = 30_000;

/** What a report needs to know about the experiment itself. */
export type ExperimentIdentity = Omit<ExperimentReport, 'checks' | 'ranAt' | 'withheld'>;

/** A claim to check. */
export interface Claim {
  readonly name: string;
  /** Matrix operations the check calls, as `capability.operation`. */
  readonly operations: readonly string[];
  /** Milliseconds before the check counts as failed; 30 s by default. */
  readonly limit?: number;
  /** A failure would be a vulnerability: keep it out of the public report until it is fixed. */
  readonly security?: boolean;
}

/** Runs checks one after another and records each result; one failing check never stops the rest. */
export class Experiment {
  readonly #identity: ExperimentIdentity;
  readonly #results: CheckResult[] = [];
  readonly #sensitive = new Set<CheckResult>();

  constructor(identity: ExperimentIdentity) {
    this.#identity = identity;
  }

  /**
   * Runs one check.
   *
   * @param claim - What is claimed, the matrix operations it calls, and its time limit.
   * @param run - Returns the evidence; throws `ClaimFailed` or `CheckBlocked`, or lets an SDK error out (a failure).
   * @returns Whether it passed, so a later check can depend on it.
   */
  async check(claim: Claim, run: () => Promise<string>): Promise<boolean> {
    const started = Date.now();
    const limit = claim.limit ?? DEFAULT_TIME_LIMIT_MS;
    const outcome = await quietly(() => measure(async () => withTimeLimit(run(), limit)));
    const { name, operations } = claim;
    const result = { name, operations, ...outcome, milliseconds: Date.now() - started };
    this.#results.push(result);
    if (claim.security && result.verdict !== 'pass') this.#sensitive.add(result);
    console.log(`${result.verdict.toUpperCase().padEnd(7)} ${name}\n        ${result.evidence}`);
    return result.verdict === 'pass';
  }

  /**
   * Writes `<id>.<sdk>.json` without the failed security checks, and, when there are any, the
   * full report to the git-ignored `private` subfolder.
   *
   * @param folder - The results folder.
   * @returns The full report.
   */
  save(folder: string): ExperimentReport {
    const report = { ...this.#identity, ranAt: new Date().toISOString(), checks: this.#results };
    const withheld = this.#sensitive.size;
    if (withheld === 0) {
      write(folder, report);
      return report;
    }
    const checks = this.#results.filter((result) => !this.#sensitive.has(result));
    write(folder, { ...report, checks, withheld });
    write(join(folder, 'private'), report);
    return report;
  }
}

function write(folder: string, report: ExperimentReport): void {
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, `${report.id}.${report.sdk}.json`), `${JSON.stringify(report, null, 2)}\n`);
}

async function measure(run: () => Promise<string>): Promise<{ verdict: Verdict; evidence: string }> {
  return run().then(
    (evidence) => ({ verdict: 'pass', evidence: redact(evidence) }),
    (error: unknown) => ({ verdict: verdictOf(error), evidence: describeError(error) }),
  );
}

function verdictOf(error: unknown): Verdict {
  if (error instanceof ClaimFailed) return 'fail';
  return error instanceof CheckBlocked ? 'blocked' : 'fail';
}
