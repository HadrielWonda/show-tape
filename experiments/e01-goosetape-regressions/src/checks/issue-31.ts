import type { IDefineFeatureOptions } from '@ductape/sdk';
import { outcome, type RegressionCheck } from '../regression-check.js';
import { flakyStepFeature } from '../regression-features.js';
import { callsTo } from '../regression-functions.js';
import { execute, freshKey, openClient, settings } from '../session.js';

export const issue31: RegressionCheck = {
  issue: 31,
  title: 'step retry options are stored but never applied to function steps',
  passWhen:
    'a function step declared with retries: 2 that fails once is retried and the run completes (2 calls)',
  async run() {
    const client = openClient();
    const defined = await client.feature.define(
      flakyStepFeature(settings.product) as IDefineFeatureOptions<unknown>,
    );
    const stored = (defined.schema.steps[0] as { options?: unknown } | undefined)?.options;
    const key = freshKey('e01-31');
    const result = await execute(client, defined.tag, { attempt_key: key, failures_before_success: 1 });
    await client.close();
    const calls = callsTo('flaky', key);
    const status: string = result.status;
    return outcome(status === 'completed' && calls === 2, [
      `stored step options: ${JSON.stringify(stored)}`,
      `function fails once, then succeeds; run status: ${status}`,
      `function calls: ${String(calls)} (2 expected with retries applied)`,
    ]);
  },
};
