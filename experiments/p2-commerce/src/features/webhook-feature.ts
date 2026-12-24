import type { IDefineFeatureOptions, IFeatureContext } from '@ductape/sdk';
import { target } from '@showtape/experiment-support';
import { accessTag } from '../setup/provider-app.js';
import { EMAIL_PRIMARY } from '../setup/providers.js';

export const DATABASE_TAG = 'showtape_postgres';
export const SEND_RECEIPT = 'showtape_send_receipt';
export const RECORD_PAYMENT = 'showtape_record_payment';

/** Input of both features: one paid reference. */
export interface PaidInput {
  readonly reference: string;
  readonly amount: number;
}

/** Emails a receipt; `idempotency_key` is what should keep it to one per payment. */
export function sendReceiptFeature(): IDefineFeatureOptions<PaidInput> {
  return paidFeature(SEND_RECEIPT, async (ctx) =>
    ctx.step('receipt', async () =>
      ctx.api.run({
        app: accessTag(EMAIL_PRIMARY),
        action: 'send',
        input: { body: { to: 'buyer@example.com', text: ctx.input.reference } },
      }),
    ),
  );
}

/** Writes one row through `ctx.database`, as the SDK's types offer. */
export function recordPaymentFeature(table: string): IDefineFeatureOptions<PaidInput> {
  return paidFeature(RECORD_PAYMENT, async (ctx) =>
    ctx.step('record', async () =>
      ctx.database.insert({
        database: DATABASE_TAG,
        table,
        data: { reference: ctx.input.reference, amount: ctx.input.amount, status: 'paid' },
      }),
    ),
  );
}

function paidFeature(
  tag: string,
  handler: (ctx: IFeatureContext<PaidInput>) => Promise<unknown>,
): IDefineFeatureOptions<PaidInput> {
  return {
    product: target.product,
    tag,
    name: tag,
    controlFlowMode: 'portable',
    recordInput: { reference: 'sample', amount: 100 },
    input: { reference: { type: 'string', required: true }, amount: { type: 'number', required: true } },
    handler,
  };
}
