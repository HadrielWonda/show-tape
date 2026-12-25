import { expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, target, unique } from '@showtape/experiment-support';
import { MockServer, paystack } from '@showtape/mocks';
import { accessTag, ensureProviderApp } from '@showtape/p2-commerce/provider-app';
import { PAYSTACK } from '@showtape/p2-commerce/providers';
import { ramp, type RampPlan, type Stage } from './ramp.js';

/** Ductape allowed load tests without naming a limit, so this stays small: ten calls at once at most. */
const PLAN: RampPlan = { stages: [1, 2, 5, 10], millisecondsPerStage: 12_000, errorLimit: 0.05 };
const TIME_LIMIT = 90_000;

await runExperiment('P5-load', 'Load: a gentle ramp to ten calls at once', async (experiment) => {
  const client = openClient();
  const mock = new MockServer(paystack());
  await mock.start(4101);
  await setup(async () => ensureProviderApp(client, PAYSTACK));

  const describe = (stages: readonly Stage[]): string =>
    stages
      .map(
        ({ workers, calls, errors, perSecond, median, p95 }) =>
          `${String(workers)} at once: ${String(calls)} calls, ${String(perSecond)}/s, median ${String(median)} ms, p95 ${String(p95)} ms, ${String(errors)} errors`,
      )
      .join('; ');
  const judge = (stages: readonly Stage[]): string => {
    const seen = describe(stages);
    const isClean = stages.length === PLAN.stages.length && stages.every((stage) => stage.errors === 0);
    expectClaim(isClean, seen);
    return seen;
  };

  await experiment.check(
    {
      name: 'reading the catalogue in Ductape Cloud stays error-free',
      operations: ['features.fetch'],
      limit: TIME_LIMIT,
    },
    async () => judge(await ramp(async () => client.feature.fetch('showtape_payment', target.product), PLAN)),
  );
  await experiment.check(
    {
      name: 'running an app action stays error-free, and every call charges exactly once',
      operations: ['actions.run'],
      limit: TIME_LIMIT,
    },
    async () => {
      const references: string[] = [];
      const charge = async (): Promise<unknown> => {
        const reference = unique('load');
        references.push(reference);
        const input = { body: { reference, amount: 100 } };
        return client.api.run({ ...target, app: accessTag(PAYSTACK), action: 'charge', input });
      };
      const seen = judge(await ramp(charge, PLAN));
      const wrong = references.filter(
        (reference) => mock.ledger.effects('charge', reference).length !== 1,
      ).length;
      expectClaim(
        wrong === 0,
        `${String(wrong)} of ${String(references.length)} calls did not charge exactly once`,
      );
      return `${seen}; ${String(references.length)} charges for ${String(references.length)} calls`;
    },
  );
  await experiment.check(
    {
      name: 'a client is as fast after 40 s of steady use as at the start',
      operations: ['actions.run'],
      limit: TIME_LIMIT,
    },
    async () => {
      const steady = openClient();
      const app = accessTag(PAYSTACK);
      const run = async (): Promise<unknown> => {
        const input = { body: { reference: unique('steady'), amount: 100 } };
        return steady.api.run({ ...target, app, action: 'charge', input });
      };
      const stages = await ramp(run, {
        stages: [1, 1, 1, 1, 1],
        millisecondsPerStage: 8000,
        errorLimit: 0.05,
      });
      const seen = `median per 8 s, one call at a time: ${stages.map((stage) => String(stage.median)).join(', ')} ms`;
      expectClaim((stages.at(-1)?.median ?? Infinity) <= (stages[0]?.median ?? 0) * 2, seen);
      return seen;
    },
  );
});
