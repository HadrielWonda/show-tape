import { outcome, type RegressionCheck } from '../regression-check.js';
import { FAILING_FEATURE } from '../regression-features.js';
import { execute, freshKey, openClient, publishRegressionFeatures } from '../session.js';

export const issue32: RegressionCheck = {
  issue: 32,
  title: 'a failed feature run reports rolled_back even when nothing was rolled back',
  passWhen: 'a run whose only step fails, with no rollback handlers, ends with status failed',
  async run() {
    const client = openClient();
    await publishRegressionFeatures(client);
    const result = await execute(client, FAILING_FEATURE, {
      attempt_key: freshKey('e01-32'),
      failures_before_success: 0,
    });
    await client.close();
    const rollback = (result as { rollback_info?: unknown }).rollback_info;
    const status: string = result.status;
    return outcome(status === 'failed', [
      `status: ${status}`,
      `rollback_info: ${JSON.stringify(rollback ?? null)}`,
    ]);
  },
};
