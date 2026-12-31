import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

/** How a check ended. */
export type Verdict = 'pass' | 'fail' | 'blocked';

/** One claim that was tested. */
export interface Check {
  readonly name: string;
  readonly verdict: Verdict;
  readonly evidence: string;
}

/** One run of one experiment through one SDK, as saved in `docs/results`. */
export interface Report {
  readonly id: string;
  readonly title: string;
  readonly sdk: 'typescript' | 'dotnet' | 'cli';
  readonly sdkVersion: string;
  readonly ranAt: string;
  readonly checks: readonly Check[];
  /** Failed security checks, which are reported privately and left out here. */
  readonly withheld?: number;
}

/** An experiment with its run through each SDK. */
export interface Experiment {
  readonly id: string;
  readonly title: string;
  readonly runs: Partial<Record<Report['sdk'], Report>>;
}

/** Reads every committed report. */
export async function readReports(folder: string): Promise<Report[]> {
  const files = (await readdir(folder)).filter((file) => file.endsWith('.json'));
  return Promise.all(
    files.map(async (file) => JSON.parse(await readFile(join(folder, file), 'utf8')) as Report),
  );
}

/** Groups reports by experiment, in id order. */
export function groupByExperiment(reports: readonly Report[]): Experiment[] {
  const ids = [...new Set(reports.map((report) => report.id))].sort((left, right) =>
    left.localeCompare(right, 'en', { numeric: true }),
  );
  return ids.map((id) => {
    const runs = reports.filter((report) => report.id === id);
    return {
      id,
      title: runs.find((run) => run.sdk === 'typescript')?.title ?? runs[0]?.title ?? id,
      runs: Object.fromEntries(runs.map((run) => [run.sdk, run])),
    };
  });
}

/** Totals over some reports. */
export function tally(reports: readonly Report[]): Record<Verdict | 'total' | 'withheld', number> {
  const checks = reports.flatMap((report) => report.checks);
  const count = (verdict: Verdict): number => checks.filter((check) => check.verdict === verdict).length;
  return {
    pass: count('pass'),
    fail: count('fail'),
    blocked: count('blocked'),
    total: checks.length,
    withheld: reports.reduce((sum, report) => sum + (report.withheld ?? 0), 0),
  };
}
