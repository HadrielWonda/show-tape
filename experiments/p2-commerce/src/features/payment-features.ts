import { FeatureBuilder, type IDefineFeatureOptions, type IFeatureContext } from '@ductape/sdk';
import { target } from '@showtape/experiment-support';
import { accessTag } from '../setup/provider-app.js';
import { PAYSTACK } from '../setup/providers.js';

const APP = accessTag(PAYSTACK);
const TWO_RETRIES = { retries: 2, retry_interval: 1000, retry_backoff: 'constant' } as const;
const ORDER_INPUT = {
  order: { type: 'string', required: true },
  unknown: { type: 'string', required: true },
};

/** Feature tags. */
export const PAYMENT = 'showtape_payment';
export const PAYMENT_WITH_ROLLBACK = 'showtape_payment_rollback';

/** What `FeatureBuilder.build()` returns; the SDK does not export the type. */
export type FeatureSchema = ReturnType<Builder['build']>;

/** Every rollback strategy the SDK's types declare. */
export const STRATEGIES = ['reverse_all', 'reverse_critical', 'compensate', 'none'] as const;
export type Strategy = (typeof STRATEGIES)[number];

/** The tag of the rollback feature for one strategy. */
export function rollbackTag(strategy: Strategy): string {
  return `showtape_rollback_${strategy}`;
}

/** Input of every feature here; `unknown` is a reference that was never charged. */
export interface PaymentInput {
  readonly order: string;
  readonly unknown: string;
}

/** `define`: one charge, retried twice, 1 s apart. */
export function paymentFeature(): IDefineFeatureOptions<PaymentInput> {
  return defined(PAYMENT, async (ctx) => ctx.step('charge', async () => charge(ctx), undefined, TWO_RETRIES));
}

/** `define`: a charge with a refund handler, then a step that always fails. */
export function paymentWithRollbackFeature(): IDefineFeatureOptions<PaymentInput> {
  return defined(PAYMENT_WITH_ROLLBACK, async (ctx) => {
    await ctx.step(
      'charge',
      async () => charge(ctx),
      async () => refund(ctx, ctx.input.order),
    );
    return ctx.step('impossible-refund', async () => refund(ctx, ctx.input.unknown));
  });
}

/**
 * `FeatureBuilder`, whose rollbacks do reach the schema: a critical charge, a second non-critical
 * charge, then a step that always fails.
 */
export function rollbackFeature(strategy: Strategy): FeatureSchema {
  const builder = new FeatureBuilder(rollbackTag(strategy))
    .name(`ShowTape rollback ${strategy}`)
    .description('E03: which charges each strategy refunds')
    .input(ORDER_INPUT)
    .options({ rollback_strategy: strategy as never });
  return addCharge(addCharge(builder, 'deposit', true), 'delivery', false)
    .step('impossible-refund')
    .action(APP, 'refund')
    .input({ body: { transaction: '$Input{unknown}', amount: 100 } })
    .dependsOn(['delivery'])
    .done()
    .build();
}

type Builder = ReturnType<FeatureBuilder['name']>;

/** Both charges share the order's reference and differ by amount. */
function addCharge(builder: Builder, tag: string, critical: boolean): Builder {
  const amount = critical ? 100 : 20;
  return builder
    .step(tag)
    .action(APP, 'charge')
    .input({ body: { reference: '$Input{order}', amount } })
    .options({ critical })
    .dependsOn(critical ? [] : ['deposit'])
    .rollback()
    .action(APP, 'refund')
    .input({ body: { transaction: '$Input{order}', amount } })
    .done()
    .done();
}

function defined(
  tag: string,
  handler: (ctx: IFeatureContext<PaymentInput>) => Promise<unknown>,
): IDefineFeatureOptions<PaymentInput> {
  return {
    product: target.product,
    tag,
    name: tag,
    controlFlowMode: 'portable',
    recordInput: { order: 'sample', unknown: 'sample' },
    input: ORDER_INPUT,
    handler,
  };
}

async function charge(ctx: IFeatureContext<PaymentInput>): Promise<unknown> {
  return ctx.api.run({
    app: APP,
    action: 'charge',
    input: { body: { reference: ctx.input.order, amount: 100 } },
    retries: 2,
  });
}

async function refund(ctx: IFeatureContext<PaymentInput>, reference: string): Promise<void> {
  await ctx.api.run({
    app: APP,
    action: 'refund',
    input: { body: { transaction: reference, amount: 100 } },
  });
}
