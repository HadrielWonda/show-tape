import { target, unique } from '@showtape/experiment-support';
import { rollbackFeature, rollbackTag } from '@showtape/p2-commerce/payment-features';
import { ensureProviderApp } from '@showtape/p2-commerce/provider-app';
import { PAYSTACK } from '@showtape/p2-commerce/providers';
import { publishFeature } from '@showtape/p2-commerce/publish-feature';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

/** A multi-step order fails at the end, and Ductape gives back every payment it had taken. */
export function refundDemo({ client, payments }: Stage): Demo {
  const run = async (tell: Tell): Promise<string> => {
    const order = unique('demo_order');
    const count = (kind: string): number => payments.ledger.effects(kind, order).length;
    tell('An order starts: take a deposit, take the delivery fee, book the courier.');
    const input = { order, unknown: `${order}_none` };
    const result = await client.feature.execute({ ...target, tag: rollbackTag('reverse_all'), input });
    tell(`The payment provider took ${String(count('charge'))} payments.`);
    tell('The last step failed, on purpose. Ductape undid the earlier steps, newest first.');
    tell(`The payment provider made ${String(count('refund'))} refunds.`);
    promise(count('charge') === 2 && count('refund') === 2, `the run ended as ${result.status}`);
    return 'Both payments were refunded. Nobody had to notice, or fix it by hand.';
  };
  const prepare = async (): Promise<void> => {
    await ensureProviderApp(client, PAYSTACK);
    await publishFeature(client, rollbackFeature('reverse_all'));
  };
  return { id: 'refund', needs: [], prepare, run };
}
