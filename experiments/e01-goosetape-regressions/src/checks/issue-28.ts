import { outcome, type RegressionCheck } from '../regression-check.js';
import { FLAKY_FEATURE } from '../regression-features.js';
import { execute, freshKey, openClient, publishRegressionFeatures } from '../session.js';

interface WriteQueue {
  size(): number;
}

export const issue28: RegressionCheck = {
  issue: 28,
  title: 'close() resolves with results still queued, and there is no public way to flush them',
  passWhen:
    'the result write queue is empty once `await close()` resolves, or the client exposes a public flush',
  async run() {
    const { resilientWriteQueue } = (await import('@ductape/sdk/dist/runtime/resilient-write-queue')) as {
      resilientWriteQueue: WriteQueue;
    };
    const client = openClient();
    await publishRegressionFeatures(client);
    const result = await execute(client, FLAKY_FEATURE, {
      attempt_key: freshKey('e01-28'),
      failures_before_success: 0,
    });
    const afterExecute = resilientWriteQueue.size();
    await client.close();
    const afterClose = resilientWriteQueue.size();
    const hasPublicFlush = typeof (client as unknown as { flush?: unknown }).flush === 'function';
    return outcome(afterClose === 0 || hasPublicFlush, [
      `execute status: ${result.status}`,
      `queued results after execute: ${String(afterExecute)}`,
      `queued results after await close(): ${String(afterClose)}`,
      `public flush() on the client: ${hasPublicFlush ? 'yes' : 'no'}`,
    ]);
  },
};
