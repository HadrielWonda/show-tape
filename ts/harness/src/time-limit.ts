import { ClaimFailed } from './claim-failed.js';

/**
 * Rejects when an operation takes longer than its limit. The operation itself is not cancelled.
 *
 * @param operation - The running operation.
 * @param milliseconds - The limit.
 * @returns The operation's result.
 * @throws {ClaimFailed} When the limit passes first.
 */
export async function withTimeLimit<Result>(
  operation: Promise<Result>,
  milliseconds: number,
): Promise<Result> {
  let timer: NodeJS.Timeout | undefined;
  const limit = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      reject(new ClaimFailed(`no answer within ${String(milliseconds / 1000)}s`));
    }, milliseconds);
  });
  return Promise.race([operation, limit]).finally(() => {
    clearTimeout(timer);
  });
}
