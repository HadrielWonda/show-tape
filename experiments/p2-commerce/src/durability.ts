import type { IExecuteFeatureOptions, IFeatureExecutionResult } from '@ductape/sdk';
import { expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, target, unique } from '@showtape/experiment-support';
import { MockServer, paystack } from '@showtape/mocks';
import {
  PAYMENT,
  PAYMENT_WITH_ROLLBACK,
  paymentFeature,
  paymentWithRollbackFeature,
  rollbackFeature,
  rollbackTag,
  STRATEGIES,
  type Strategy,
} from './features/payment-features.js';
import { publishFeature } from './setup/publish-feature.js';
import { ensureProviderApp } from './setup/provider-app.js';
import { PAYSTACK } from './setup/providers.js';

/** The amounts the mock should see refunded, last step first: 20 is the delivery, 100 the critical deposit. */
const EXPECTED_REFUNDS: Record<Strategy, string> = {
  reverse_all: '20,100',
  reverse_critical: '100',
  compensate: '20,100',
  none: '',
};
const FAIL_TWICE = [{ route: 'POST /charge', kind: 'status', status: 503, times: 2 }] as const;

await runExperiment(
  'P2-durability',
  'Durable payments: retries, rollback, replay, idempotency',
  async (experiment) => {
    const client = openClient();
    const mock = new MockServer(paystack());
    await mock.start(4101);
    await setup(() => ensureProviderApp(client, PAYSTACK));

    const charges = (order: string): number => mock.ledger.effects('charge', order).length;
    const execute = async (
      tag: string,
      order: string,
      options: Partial<IExecuteFeatureOptions> = {},
    ): Promise<IFeatureExecutionResult> => {
      const input = { order, unknown: `${order}-unknown` };
      return client.feature.execute({ ...target, tag, input, ...options });
    };

    const ready = await experiment.check(
      {
        name: 'features can be published with define and with FeatureBuilder',
        operations: ['features.define', 'features.create', 'features.fetch', 'features.update'],
        limit: 90_000,
      },
      async () => {
        await client.feature.define(paymentFeature() as never);
        await client.feature.define(paymentWithRollbackFeature() as never);
        for (const strategy of STRATEGIES) await publishFeature(client, rollbackFeature(strategy));
        return '6 features published';
      },
    );
    if (!ready) return;

    await experiment.check(
      { name: 'a payment runs and charges once', operations: ['features.execute', 'actions.run'] },
      async () => {
        const order = unique('order');
        const result = await execute(PAYMENT, order);
        const seen = `status ${result.status}, ${String(charges(order))} charge, ${String(result.execution_time)} ms`;
        expectClaim(charges(order) === 1 && result.error === undefined, seen);
        return seen;
      },
    );

    await experiment.check(
      {
        name: 'E02: an API step with retries: 2 and retry_interval: 1000 survives two 503s, 1 s apart',
        operations: ['features.execute'],
      },
      async () => {
        mock.ledger.clear();
        mock.faults.configure(FAIL_TWICE);
        const result = await execute(PAYMENT, unique('order')).finally(() => {
          mock.faults.configure([]);
        });
        const times = mock.ledger.calls('/charge').map((call) => call.at);
        const gaps = times.slice(1).map((at, index) => at - (times[index] ?? at));
        const seen = `status ${result.status}, ${String(times.length)} requests, gaps [${gaps.join()}] ms`;
        expectClaim(result.error === undefined && times.length === 3, seen);
        expectClaim(
          gaps.every((gap) => gap >= 900 && gap < 3000),
          seen,
        );
        return seen;
      },
    );

    await experiment.check(
      {
        name: 'a rollback handler passed to ctx.step is stored and runs',
        operations: ['features.define', 'features.execute'],
      },
      async () => {
        const order = unique('order');
        const result = await execute(PAYMENT_WITH_ROLLBACK, order);
        const refunds = mock.ledger.effects('refund', order).length;
        const seen = `status ${result.status}, ${String(charges(order))} charge, ${String(refunds)} refunds`;
        expectClaim(refunds === 1, seen);
        return seen;
      },
    );

    for (const strategy of STRATEGIES)
      await experiment.check(
        {
          name: `E03: rollback_strategy ${strategy} refunds what it says (FeatureBuilder)`,
          operations: ['features.execute'],
        },
        async () => {
          const order = unique('order');
          const result = await execute(rollbackTag(strategy), order);
          const refunded = mock.ledger.effects('refund', order).map((effect) => effect.detail.amount);
          const reported = result.rollback_info?.rolled_back_steps ?? [];
          const seen = `status ${result.status}; ${String(charges(order))} charges; refunded [${refunded.join()}]; reported [${reported.join()}]`;
          expectClaim(charges(order) === 2, seen);
          expectClaim(
            refunded.join() === EXPECTED_REFUNDS[strategy] && refunded.length === reported.length,
            seen,
          );
          return seen;
        },
      );

    await experiment.check(
      {
        name: 'E04: a successful payment can be replayed without a second charge',
        operations: ['features.replay'],
      },
      async () => {
        const order = unique('order');
        const { feature_id: runId } = await execute(PAYMENT, order);
        await client.feature.replay({ ...target, feature_id: runId });
        const seen = `${String(charges(order))} charges after replay`;
        expectClaim(charges(order) === 1, seen);
        return seen;
      },
    );

    await experiment.check(
      {
        name: 'E08: the same idempotency_key twice in a row charges once',
        operations: ['features.execute'],
      },
      async () => {
        const order = unique('order');
        const first = await execute(PAYMENT, order, { idempotency_key: order });
        const second = await execute(PAYMENT, order, { idempotency_key: order });
        const seen = `${String(charges(order))} charges; same run: ${String(first.feature_id === second.feature_id)}`;
        expectClaim(charges(order) === 1, seen);
        return seen;
      },
    );

    await experiment.check(
      {
        name: 'E08: the same idempotency_key ten times at once charges once',
        operations: ['features.execute'],
        limit: 60_000,
      },
      async () => {
        const order = unique('order');
        const calls = Array.from({ length: 10 }, async () =>
          execute(PAYMENT, order, { idempotency_key: order }),
        );
        const attempts = await Promise.allSettled(calls);
        const completed = attempts.filter((attempt) => attempt.status === 'fulfilled').length;
        const seen = `${String(charges(order))} charges from 10 calls, ${String(completed)} returned a result`;
        expectClaim(charges(order) === 1, seen);
        return seen;
      },
    );
  },
);
