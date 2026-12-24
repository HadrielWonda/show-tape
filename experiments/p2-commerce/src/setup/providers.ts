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
