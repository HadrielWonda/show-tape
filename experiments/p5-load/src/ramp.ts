/** What one stage of a ramp measured. */
export interface Stage {
  readonly workers: number;
  readonly calls: number;
  readonly errors: number;
  readonly perSecond: number;
  readonly median: number;
  readonly p95: number;
}

/** How a ramp runs. */
export interface RampPlan {
  /** Calls in flight at once, stage by stage. */
  readonly stages: readonly number[];
  readonly millisecondsPerStage: number;
  /** The ramp stops after a stage with a larger share of errors than this. */
  readonly errorLimit: number;
}

/**
 * Calls an operation with more and more workers, each starting its next call when the last one ends.
 * It stops by itself once errors pass the limit, so it never pushes a struggling service.
 *
 * @param operation - One call; rejecting counts as an error.
 * @param plan - The stages.
 */
export async function ramp(operation: () => Promise<unknown>, plan: RampPlan): Promise<Stage[]> {
  const stages: Stage[] = [];
  for (const workers of plan.stages) {
    const stage = await runStage(operation, workers, plan.millisecondsPerStage);
    stages.push(stage);
    if (stage.errors / stage.calls > plan.errorLimit) break;
  }
  return stages;
}

async function runStage(
  operation: () => Promise<unknown>,
  workers: number,
  milliseconds: number,
): Promise<Stage> {
  const start = performance.now();
  const times: number[] = [];
  let errors = 0;
  const work = async (): Promise<void> => {
    while (performance.now() - start < milliseconds) {
      const began = performance.now();
      await operation().catch(() => (errors += 1));
      times.push(performance.now() - began);
    }
  };
  await Promise.all(Array.from({ length: workers }, work));
  const seconds = (performance.now() - start) / 1000;
  times.sort((left, right) => left - right);
  return {
    workers,
    calls: times.length,
    errors,
    perSecond: Number((times.length / seconds).toFixed(1)),
    median: percentile(times, 0.5),
    p95: percentile(times, 0.95),
  };
}

function percentile(sorted: readonly number[], share: number): number {
  return Math.round(sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * share))] ?? 0);
}
