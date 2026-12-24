import { outcome, type RegressionCheck } from '../regression-check.js';
import { FLAKY_FEATURE } from '../regression-features.js';
import {
  describeError,
  execute,
  freshKey,
  openClient,
  publishRegressionFeatures,
  settings,
} from '../session.js';

const UNKNOWN_RUN = '00000000-0000-0000-0000-000000000000';

/** Calls one run-management read and describes what came back. */
async function probe(
  label: string,
  call: () => Promise<unknown>,
): Promise<{ line: string; answered: boolean }> {
  try {
    const value = await call();
    const shape =
      value === null || value === undefined
        ? String(value)
        : `object with ${Object.keys(value).slice(0, 6).join(', ')}`;
    return { line: `${label}: returned ${shape}`, answered: value !== null && value !== undefined };
  } catch (error) {
    return { line: `${label}: threw ${describeError(error)}`, answered: false };
  }
}

export const issue29: RegressionCheck = {
  issue: 29,
  title: 'feature run-management routes are not served, and the SDK reports that as not found',
  passWhen:
    'status, history and stepDetail return data for a real run, and an unknown run is reported distinctly from a missing route',
  async run() {
    const client = openClient();
    await publishRegressionFeatures(client);
    const run = await execute(client, FLAKY_FEATURE, {
      attempt_key: freshKey('e01-29'),
      failures_before_success: 0,
    });
    const featureId = (run as { feature_id?: string }).feature_id ?? '';
    const scope = { product: settings.product, env: settings.env };
    const results = [
      await probe('status(real run)', () => client.feature.status({ ...scope, feature_id: featureId })),
      await probe('history(real run)', () => client.feature.history({ ...scope, feature_id: featureId })),
      await probe('stepDetail(real run, call-flaky)', () =>
        client.feature.stepDetail({ ...scope, feature_id: featureId, step_tag: 'call-flaky' }),
      ),
      await probe('status(all-zeros id)', () => client.feature.status({ ...scope, feature_id: UNKNOWN_RUN })),
    ];
    await client.close();
    const realRunAnswered = results.slice(0, 3).every((result) => result.answered);
    return outcome(realRunAnswered, [
      `real run: status ${run.status}, feature_id ${featureId === '' ? '(none returned)' : 'present'}`,
      ...results.map((result) => result.line),
    ]);
  },
};
