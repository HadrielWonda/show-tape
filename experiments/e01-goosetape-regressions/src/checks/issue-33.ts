import { readRequiredVariables } from '@showtape/platform';
import { outcome, type RegressionCheck } from '../regression-check.js';
import { FLAKY_FEATURE } from '../regression-features.js';
import { describeError, freshKey, openClient, publishRegressionFeatures, settings } from '../session.js';

export const issue33: RegressionCheck = {
  issue: 33,
  title: 'feature.dispatch always throws Queues not configured, even with Redis and monitor() running',
  passWhen: 'with redis_url and monitor() running, dispatch returns a job_id that jobs can look up',
  async run() {
    const { REDIS_URL } = readRequiredVariables(['REDIS_URL'], 'Redis (rediss://) for dispatch');
    const client = openClient({ redisUrl: REDIS_URL });
    // monitor() must come first: once any other call has opened the SDK's cache Redis client
    // (maxRetriesPerRequest: 1), monitor() reuses it for BullMQ, which rejects it (new finding).
    await client.monitor();
    await publishRegressionFeatures(client);
    const evidence = [
      `monitor() called before any other SDK call; client has a jobs queue: ${String(Boolean((client as unknown as { jobsQueue?: unknown }).jobsQueue))}`,
    ];
    const dispatched = await client.feature
      .dispatch({
        product: settings.product,
        env: settings.env,
        feature: FLAKY_FEATURE,
        input: { attempt_key: freshKey('e01-33'), failures_before_success: 0 },
      })
      .then(
        (value) => ({ value }),
        (error: unknown) => ({ error: describeError(error) }),
      );
    if ('error' in dispatched) {
      await client.close();
      return outcome(false, [...evidence, `dispatch threw: ${dispatched.error}`]);
    }
    const jobId = (dispatched.value as { job_id?: string }).job_id ?? '';
    const lookup = await client.jobs.get(jobId).then(
      () => 'found',
      (error: unknown) => `threw ${describeError(error)}`,
    );
    await client.close();
    return outcome(lookup === 'found', [
      ...evidence,
      `dispatch returned job_id ${jobId === '' ? '(none)' : jobId}`,
      `jobs.get(job_id): ${lookup}`,
    ]);
  },
};
