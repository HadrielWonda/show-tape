import type { IDefineFeatureOptions, IFeatureExecutionResult } from '@ductape/sdk';
import { describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, sleep, target, unique } from '@showtape/experiment-support';
import { MockServer, paystack } from '@showtape/mocks';
import { FLOW, flowFeatures } from './features/flow-features.js';
import { ensureProviderApp } from './setup/provider-app.js';
import { PAYSTACK } from './setup/providers.js';

await runExperiment(
  'P2-control-flow',
  'Control flow: branches, loops, child features, sleep, signals',
  async (experiment) => {
    const client = openClient();
    const mock = new MockServer(paystack());
    await mock.start(4101);
    await setup(() => ensureProviderApp(client, PAYSTACK));

    const amounts = (order: string): string =>
      mock.ledger
        .effects('charge', order)
        .map((effect) => effect.detail.amount)
        .join();
    const execute = async (tag: string, order: string, method = 'card'): Promise<IFeatureExecutionResult> =>
      client.feature.execute({ ...target, tag, input: { order, method } });
    const summary = (result: IFeatureExecutionResult, order: string): string =>
      `status ${result.status}, charged [${amounts(order)}]${result.error ? `, error: ${result.error}` : ''}`;

    for (const feature of flowFeatures())
      await experiment.check(
        { name: `${feature.tag} can be defined`, operations: ['features.define'] },
        async () => {
          const { schema } = await client.feature.define(feature as IDefineFeatureOptions<unknown>);
          return `steps: ${schema.steps.map((step) => step.tag).join()}`;
        },
      );

    await experiment.check(
      { name: 'ctx.branch takes only the matching side', operations: ['features.execute'] },
      async () => {
        const [card, transfer] = [unique('order'), unique('order')];
        await execute(FLOW.branch, card, 'card');
        await execute(FLOW.branch, transfer, 'transfer');
        const seen = `card charged [${amounts(card)}], transfer charged [${amounts(transfer)}]`;
        expectClaim(amounts(card) === '1' && amounts(transfer) === '2', seen);
        return seen;
      },
    );
    await experiment.check(
      { name: 'ctx.each runs once per item, and a checkpoint follows', operations: ['features.execute'] },
      async () => {
        const order = unique('order');
        const result = await execute(FLOW.each, order);
        expectClaim(amounts(order) === '10,20', summary(result, order));
        return `${summary(result, order)}; completed ${result.completed_steps.join()}`;
      },
    );
    await experiment.check(
      { name: 'a child feature runs with its parent’s input', operations: ['features.execute'] },
      async () => {
        const order = unique('order');
        const result = await execute(FLOW.parent, order);
        expectClaim(amounts(order) === '7', summary(result, order));
        return summary(result, order);
      },
    );
    await experiment.check(
      { name: 'ctx.sleep(2000) waits about 2 s', operations: ['features.execute'] },
      async () => {
        const order = unique('order');
        const result = await execute(FLOW.sleep, order);
        const [first, second] = mock.ledger.effects('charge', order).map((effect) => effect.at);
        const gap = (second ?? 0) - (first ?? 0);
        expectClaim(gap >= 1900 && gap < 4000, `${String(gap)} ms apart; ${summary(result, order)}`);
        return `${String(gap)} ms apart`;
      },
    );
    await experiment.check(
      {
        name: 'E07: a signal sent while the feature waits lets it continue',
        operations: ['features.signal', 'features.execute'],
        limit: 40_000,
      },
      async () => {
        mock.ledger.clear();
        const order = unique('order');
        const running = execute(FLOW.signal, order);
        await sleep(4000);
        const [announced] = mock.ledger.effects('charge');
        const runId = announced?.reference ?? 'the feature never reached the wait';
        const signal = { feature_id: runId, signal: 'payment-confirmed', payload: {} };
        const sent = await client.feature.signal({ ...target, ...signal }).then(() => 'sent', describeError);
        const result = await running;
        expectClaim(amounts(order) === '5', `signal: ${sent}; ${summary(result, order)}`);
        return `signal: ${sent}; ${summary(result, order)}`;
      },
    );
    await experiment.check(
      {
        name: 'E07: a wait that times out fails the run and nothing after it happens',
        operations: ['features.execute'],
        limit: 40_000,
      },
      async () => {
        const order = unique('order');
        const result = await execute(FLOW.signal, order);
        expectClaim(amounts(order) === '' && result.error !== undefined, summary(result, order));
        return summary(result, order);
      },
    );
    await experiment.check(
      { name: 'ctx.triggerRollback stops the run', operations: ['features.execute'] },
      async () => {
        const order = unique('order');
        const result = await execute(FLOW.trigger, order);
        expectClaim(amounts(order) === '', summary(result, order));
        return summary(result, order);
      },
    );
  },
);
