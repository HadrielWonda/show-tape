import { createHmac } from 'node:crypto';
import type { MockProvider } from '../server/mock-server.js';
import type { MockRequest, MockResponse, Route } from '../server/route.js';
import type { WebhookConfig } from '../server/webhook-config.js';

/**
 * Mock Paystack: initialize, verify, charge and refund, with `charge.success` webhooks. Like the
 * real API it refuses a reference that was already used, but only on `/transaction/initialize`:
 * `/charge` creates a new charge every time, so a double charge is visible in the ledger.
 *
 * @param webhook - Where to deliver events; none when absent.
 */
export function paystack(webhook?: WebhookConfig): MockProvider {
  const references = new Set<string>();
  return { routes: [initialize(references), VERIFY, CHARGE, REFUND], ...(webhook ? { webhook } : {}) };
}

/** Signs a raw body as Paystack does: HMAC-SHA512, hex, in `x-paystack-signature`. */
export function paystackSignature(secretKey: string): WebhookConfig['sign'] {
  return (rawBody) => ({
    'x-paystack-signature': createHmac('sha512', secretKey).update(rawBody).digest('hex'),
  });
}

function initialize(references: Set<string>): Route {
  return {
    method: 'POST',
    path: '/transaction/initialize',
    handle: (request): MockResponse => {
      const reference = text(request, 'reference');
      if (references.has(reference))
        return { status: 400, body: { status: false, message: 'Duplicate Transaction Reference' } };
      references.add(reference);
      const data = {
        authorization_url: `https://checkout.example.invalid/${reference}`,
        access_code: reference,
        reference,
      };
      return { status: 200, body: { status: true, message: 'Authorization URL created', data } };
    },
  };
}

const VERIFY: Route = {
  method: 'GET',
  path: '/transaction/verify/',
  handle: (request, ledger) => {
    const reference = request.path.slice('/transaction/verify/'.length);
    const [charge] = ledger.effects('charge', reference);
    const data = {
      reference,
      status: charge ? 'success' : 'abandoned',
      amount: charge?.detail.amount ?? 0,
      currency: 'NGN',
    };
    return { status: 200, body: { status: true, message: 'Verification successful', data } };
  },
};

const CHARGE: Route = {
  method: 'POST',
  path: '/charge',
  handle: (request, ledger, sendWebhook) => {
    const reference = text(request, 'reference');
    const amount = Number(request.body.amount);
    ledger.happened('charge', reference, { amount });
    const data = { reference, amount, status: 'success', currency: 'NGN' };
    sendWebhook({ event: 'charge.success', data });
    return { status: 200, body: { status: true, message: 'Charge attempted', data } };
  },
};

const REFUND: Route = {
  method: 'POST',
  path: '/refund',
  handle: (request, ledger) => {
    const reference = text(request, 'transaction');
    if (ledger.effects('charge', reference).length === 0)
      return { status: 404, body: { status: false, message: 'Transaction not found' } };
    ledger.happened('refund', reference, { amount: Number(request.body.amount) });
    return {
      status: 200,
      body: {
        status: true,
        message: 'Refund has been queued',
        data: { transaction: { reference }, status: 'pending' },
      },
    };
  },
};

function text(request: MockRequest, field: string): string {
  const value = request.body[field];
  return typeof value === 'string' ? value : '';
}
