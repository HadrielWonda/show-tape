import type { ProviderApp } from './provider-app.js';

/** Mock Paystack on its fixed port. */
export const PAYSTACK: ProviderApp = {
  name: 'showtape_paystack',
  baseUrl: 'http://127.0.0.1:4101',
  actions: [
    { tag: 'charge', method: 'POST', resource: '/charge', body: { reference: 'order_1', amount: 1000 } },
    { tag: 'refund', method: 'POST', resource: '/refund', body: { transaction: 'order_1', amount: 1000 } },
    {
      tag: 'verify',
      method: 'GET',
      resource: '/transaction/verify/:reference',
      params: { reference: 'order_1' },
    },
  ],
};

/** Mock Stripe on its fixed port. */
export const STRIPE: ProviderApp = {
  name: 'showtape_stripe',
  baseUrl: 'http://127.0.0.1:4102',
  actions: [
    {
      tag: 'payment_intent',
      method: 'POST',
      resource: '/v1/payment_intents',
      body: { amount: 1000, currency: 'ngn' },
      headers: { 'Idempotency-Key': 'order_1' },
    },
    {
      tag: 'refund',
      method: 'POST',
      resource: '/v1/refunds',
      body: { payment_intent: 'pi_1', amount: 1000 },
    },
  ],
};

/** Mock email providers on their fixed ports: the primary and its fallback. */
export const EMAIL_PRIMARY = emailProvider('showtape_email_primary', 4103);
export const EMAIL_BACKUP = emailProvider('showtape_email_backup', 4104);

/**
 * `send` declares only a body, as most actions do. `send_replied` declares every section and a
 * success response, because SDK 0.7.4 cannot build a quota on an action that leaves any out.
 */
function emailProvider(name: string, port: number): ProviderApp {
  const send = {
    method: 'POST',
    resource: '/send',
    body: { to: 'a@example.com', text: 'Paid' },
  } as const;
  return {
    name,
    baseUrl: `http://127.0.0.1:${String(port)}`,
    actions: [
      { ...send, tag: 'send' },
      {
        ...send,
        tag: 'send_replied',
        query: {},
        params: {},
        headers: {},
        response: { id: 'message_1', status: 'queued' },
      },
    ],
  };
}
