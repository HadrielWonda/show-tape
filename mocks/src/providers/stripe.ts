import { createHmac, randomUUID } from 'node:crypto';
import type { MockProvider } from '../server/mock-server.js';
import type { MockRequest, MockResponse, Route } from '../server/route.js';
import type { WebhookConfig } from '../server/webhook-config.js';

/** Mock Stripe: PaymentIntents and refunds, honouring `Idempotency-Key` as the real API does. */
export function stripe(webhook?: WebhookConfig): MockProvider {
  const byIdempotencyKey = new Map<string, unknown>();
  return { routes: [paymentIntents(byIdempotencyKey), REFUNDS], ...(webhook ? { webhook } : {}) };
}

/** Signs a raw body as Stripe does: `t=<seconds>,v1=<HMAC-SHA256 of "t.body">`. */
export function stripeSignature(secret: string, now: () => number = Date.now): WebhookConfig['sign'] {
  return (rawBody) => {
    const timestamp = String(Math.floor(now() / 1000));
    const signature = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
    return { 'stripe-signature': `t=${timestamp},v1=${signature}` };
  };
}

function paymentIntents(byIdempotencyKey: Map<string, unknown>): Route {
  return {
    method: 'POST',
    path: '/v1/payment_intents',
    handle: (request, ledger, sendWebhook): MockResponse => {
      const key = String(request.headers['idempotency-key'] ?? randomUUID());
      const known = byIdempotencyKey.get(key);
      if (known !== undefined) return { status: 200, body: known };
      const intent = newIntent(request);
      byIdempotencyKey.set(key, intent);
      ledger.happened('charge', intent.id, { amount: intent.amount });
      sendWebhook({ type: 'payment_intent.succeeded', data: { object: intent } });
      return { status: 200, body: intent };
    },
  };
}

function newIntent({ body }: MockRequest): { id: string; amount: number } & Record<string, unknown> {
  const amount = Number(body.amount);
  return {
    id: `pi_${randomUUID()}`,
    object: 'payment_intent',
    amount,
    currency: body.currency,
    status: 'succeeded',
  };
}

const REFUNDS: Route = {
  method: 'POST',
  path: '/v1/refunds',
  handle: (request, ledger) => {
    const reference = String(request.body.payment_intent);
    if (ledger.effects('charge', reference).length === 0)
      return { status: 404, body: { error: { code: 'resource_missing' } } };
    ledger.happened('refund', reference, { amount: Number(request.body.amount) });
    return {
      status: 200,
      body: { id: `re_${randomUUID()}`, object: 'refund', payment_intent: reference, status: 'succeeded' },
    };
  },
};
