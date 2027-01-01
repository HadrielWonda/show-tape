import { setTimeout as sleep } from 'node:timers/promises';

/** How often to try, how long to wait in between, and which failures are worth another try. */
export interface Retry {
  readonly attempts: number;
  readonly pause: number;
  readonly isWorthIt: (error: unknown) => boolean;
}

/** Whether the CLI's client could not reach Ductape at all, as opposed to being refused. */
export function isUnreachable(error: unknown): boolean {
  const { details } = error as { details?: { code?: string } };
  return details?.code === 'NETWORK_ERROR';
}

/** Repeats a call that is safe to repeat, and gives up with its last error. */
export async function withRetry<Result>(call: () => Promise<Result>, retry: Retry): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    if (retry.attempts <= 1 || !retry.isWorthIt(error)) throw error;
  }
  await sleep(retry.pause);
  return withRetry(call, { ...retry, attempts: retry.attempts - 1 });
}
