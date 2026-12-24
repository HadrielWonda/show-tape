import type { IDefineFeatureOptions, IFeatureContext } from '@ductape/sdk';
import { target } from '@showtape/experiment-support';
import { accessTag } from '../setup/provider-app.js';
import { PAYSTACK } from '../setup/providers.js';

const APP = accessTag(PAYSTACK);
const TEXT = { type: 'string', required: true };

/** Input of every flow feature: a reference, and which branch to take. */
export interface FlowInput {
  readonly order: string;
  readonly method: string;
}

/** Feature tags, all prefixed for the shared product. */
export const FLOW = {
  branch: 'showtape_flow_branch',
  each: 'showtape_flow_each',
  child: 'showtape_flow_child',
  parent: 'showtape_flow_parent',
  signal: 'showtape_flow_signal',
  sleep: 'showtape_flow_sleep',
  trigger: 'showtape_flow_trigger',
} as const;

/** Every flow feature, children before parents. */
export function flowFeatures(): IDefineFeatureOptions<FlowInput>[] {
  return [branching(), looping(), child(), parent(), signalled(), sleeping(), triggered()];
}

/** Charges 1 when paying by card, 2 otherwise. */
function branching(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.branch, async (ctx) => {
    await ctx.branch(ctx.when.eq(ctx.input.method, 'card'), {
      then: async () => charge(ctx, 'card', { reference: ctx.input.order, amount: 1 }),
      else: async () => charge(ctx, 'transfer', { reference: ctx.input.order, amount: 2 }),
    });
  });
}

/** Charges 10 and 20 from a fixed list, with a checkpoint after. */
function looping(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.each, async (ctx) => {
    await ctx.each([10, 20], async (amount) => {
      await charge(ctx, `item-${String(amount)}`, { reference: ctx.input.order, amount: amount });
    });
    await ctx.checkpoint('items-charged');
  });
}

function child(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.child, async (ctx) => {
    await charge(ctx, 'child-charge', { reference: ctx.input.order, amount: 7 });
  });
}

function parent(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.parent, async (ctx) => {
    const { order, method } = ctx.input;
    await ctx.feature('payment', FLOW.child, { order, method });
  });
}

/** Charges 1 with the run's own id as the reference (so a test can learn it), waits, then charges the order. */
function signalled(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.signal, async (ctx) => {
    await charge(ctx, 'announce', { reference: ctx.feature_id, amount: 1 });
    await ctx.waitForSignal('payment-confirmed', { timeout: 12_000 });
    await charge(ctx, 'after-signal', { reference: ctx.input.order, amount: 5 });
  });
}

function sleeping(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.sleep, async (ctx) => {
    await charge(ctx, 'before', { reference: ctx.input.order, amount: 1 });
    await ctx.sleep(2000);
    await charge(ctx, 'after', { reference: ctx.input.order, amount: 1 });
  });
}

/** Asks for a rollback, then would charge; the charge should never happen. */
function triggered(): IDefineFeatureOptions<FlowInput> {
  return flow(FLOW.trigger, async (ctx) => {
    await ctx.triggerRollback('customer cancelled');
    await charge(ctx, 'after-rollback', { reference: ctx.input.order, amount: 9 });
  });
}

function flow(
  tag: string,
  handler: (ctx: IFeatureContext<FlowInput>) => Promise<unknown>,
): IDefineFeatureOptions<FlowInput> {
  return {
    product: target.product,
    tag,
    name: tag,
    controlFlowMode: 'portable',
    recordInput: { order: 'sample', method: 'card' },
    input: { order: TEXT, method: TEXT },
    handler,
  };
}

async function charge(
  ctx: IFeatureContext<FlowInput>,
  step: string,
  body: { reference: string; amount: number },
): Promise<unknown> {
  return ctx.step(step, async () => ctx.api.run({ app: APP, action: 'charge', input: { body } }));
}
