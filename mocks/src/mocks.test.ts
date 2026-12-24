import { createHmac } from 'node:crypto';
import * as fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FaultEngine,
  messaging,
  MockServer,
  paystack,
  paystackSignature,
  stripe,
  stripeSignature,
  type FaultRule,
  type MockProvider,
} from './index.js';

const running: MockServer[] = [];

async function open(
  provider: MockProvider,
  rules: FaultRule[] = [],
): Promise<{ server: MockServer; url: string }> {
  const server = new MockServer(provider);
  running.push(server);
  server.faults.configure(rules);
  return { server, url: await server.start() };
}

async function post(url: string, body: unknown, headers: Record<string, string> = {}): Promise<Response> {
  return fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

afterEach(async () => {
  await Promise.all(running.splice(0).map((server) => server.stop()));
});

describe('FaultEngine', () => {
  it('gives the same faults for the same seed', async () => {
    await fc.assert(
      fc.property(fc.integer(), fc.integer({ min: 0, max: 100 }), (seed, percent) => {
        const strikes = (): number[] => {
          const engine = new FaultEngine();
          engine.configure([{ route: 'GET /', kind: 'status', percent }], seed);
          return Array.from({ length: 30 }, () => engine.faultsFor('GET', '/x').length);
        };
        expect(strikes()).toEqual(strikes());
      }),
    );
  });

  it('hits about the requested share', () => {
    const engine = new FaultEngine();
    engine.configure([{ route: 'GET /', kind: 'status', percent: 20 }], 7);
    const hits = Array.from({ length: 5000 }, () => engine.faultsFor('GET', '/').length).filter(
      Boolean,
    ).length;
    expect(hits).toBeGreaterThan(850);
    expect(hits).toBeLessThan(1150);
  });

  it('wears out after `times`, and only on its route', () => {
    const engine = new FaultEngine();
    engine.configure([{ route: 'POST /charge', kind: 'status', times: 2 }]);
    expect(engine.faultsFor('GET', '/charge')).toHaveLength(0);
    expect([1, 2, 3].map(() => engine.faultsFor('POST', '/charge').length)).toEqual([1, 1, 0]);
  });
});

describe('paystack', () => {
  it('charges, verifies and refunds, recording each side effect', async () => {
    const { server, url } = await open(paystack());
    await post(`${url}/charge`, { reference: 'r1', amount: 500 });
    const verified = (await (await fetch(`${url}/transaction/verify/r1`)).json()) as {
      data: { status: string; amount: number };
    };
    const unknown = (await (await fetch(`${url}/transaction/verify/r2`)).json()) as {
      data: { status: string };
    };
    expect(verified.data).toMatchObject({ status: 'success', amount: 500 });
    expect(unknown.data.status).toBe('abandoned');
    expect((await post(`${url}/refund`, { transaction: 'r1', amount: 500 })).status).toBe(200);
    expect((await post(`${url}/refund`, { transaction: 'nope' })).status).toBe(404);
    expect(server.ledger.effects('refund')).toHaveLength(1);
  });

  it('refuses a reused reference on initialize', async () => {
    const { url } = await open(paystack());
    expect((await post(`${url}/transaction/initialize`, { reference: 'r' })).status).toBe(200);
    expect((await post(`${url}/transaction/initialize`, { reference: 'r' })).status).toBe(400);
  });

  it('delivers signed webhooks, duplicated on demand', async () => {
    const receiver = await open(messaging('email'));
    const webhook = { url: `${receiver.url}/hook`, sign: paystackSignature('key') };
    const { url } = await open(paystack(webhook), [
      { route: 'POST /charge', kind: 'duplicate-webhook', copies: 2 },
    ]);
    await post(`${url}/charge`, { reference: 'r1', amount: 1 });
    await vi.waitFor(() => {
      expect(receiver.server.ledger.calls('/hook')).toHaveLength(3);
    });
    expect(webhook.sign('body')).toEqual({
      'x-paystack-signature': createHmac('sha512', 'key').update('body').digest('hex'),
    });
  });

  it('delivers a held webhook after a later one', async () => {
    const receiver = await open(messaging('email'));
    const { url } = await open(paystack({ url: `${receiver.url}/hook`, sign: () => ({}) }), [
      { route: 'POST /charge', kind: 'hold-webhook', milliseconds: 150, times: 1 },
    ]);
    await post(`${url}/charge`, { reference: 'first', amount: 1 });
    await post(`${url}/charge`, { reference: 'second', amount: 1 });
    await vi.waitFor(() => {
      expect(receiver.server.ledger.calls('/hook')).toHaveLength(2);
    });
    const order = receiver.server.ledger
      .calls('/hook')
      .map((call) => (call.body as { data: { reference: string } }).data.reference);
    expect(order).toEqual(['second', 'first']);
  });
});

describe('stripe', () => {
  it('charges once per idempotency key and refunds', async () => {
    const { server, url } = await open(stripe());
    const pay = async (): Promise<{ id: string }> =>
      (await (
        await fetch(`${url}/v1/payment_intents`, {
          method: 'POST',
          headers: { 'idempotency-key': 'k' },
          body: new URLSearchParams({ amount: '5', currency: 'usd' }),
        })
      ).json()) as { id: string };
    const [first, second] = [await pay(), await pay()];
    expect(first.id).toBe(second.id);
    expect(server.ledger.effects('charge')).toHaveLength(1);
    expect((await post(`${url}/v1/refunds`, { payment_intent: first.id, amount: 5 })).status).toBe(200);
    expect((await post(`${url}/v1/refunds`, { payment_intent: 'pi_x' })).status).toBe(404);
  });

  it('signs with a timestamp', () => {
    const expected = createHmac('sha256', 's').update('10.body').digest('hex');
    expect(stripeSignature('s', () => 10_999)('body')).toEqual({ 'stripe-signature': `t=10,v1=${expected}` });
  });
});

describe('faults over HTTP', () => {
  it('fails twice, then succeeds', async () => {
    const { server, url } = await open(messaging('sms'), [
      { route: 'POST /send', kind: 'status', status: 503, times: 2 },
    ]);
    const statuses = [];
    for (let attempt = 0; attempt < 3; attempt += 1)
      statuses.push((await post(`${url}/send`, { to: '+1', text: 'x' })).status);
    expect(statuses).toEqual([503, 503, 202]);
    expect(server.ledger.effects('sms')).toHaveLength(1);
  });

  it('drops the response after committing the charge', async () => {
    const { server, url } = await open(paystack(), [{ route: 'POST /charge', kind: 'drop-after-commit' }]);
    await expect(post(`${url}/charge`, { reference: 'r', amount: 1 })).rejects.toThrow();
    expect(server.ledger.effects('charge', 'r')).toHaveLength(1);
  });

  it('delays, rejects bad input, and answers unknown routes and odd bodies', async () => {
    const { url } = await open(messaging('email'), [
      { route: 'POST /send', kind: 'delay', milliseconds: 60 },
    ]);
    const started = Date.now();
    expect((await post(`${url}/send`, {})).status).toBe(422);
    expect(Date.now() - started).toBeGreaterThanOrEqual(55);
    expect((await fetch(`${url}/nope`, { method: 'POST', body: 'not json' })).status).toBe(404);
  });

  it('is controlled over HTTP: faults, ledger and reset', async () => {
    const { url } = await open(messaging('email'));
    await post(`${url}/__faults`, { rules: [{ route: 'POST /send', kind: 'status', status: 500 }] });
    expect((await post(`${url}/send`, { to: 'a' })).status).toBe(500);
    await post(`${url}/__reset`, {});
    expect((await post(`${url}/send`, { to: 'a' })).status).toBe(202);
    const { effects } = (await (await fetch(`${url}/__ledger`)).json()) as { effects: unknown[] };
    expect(effects).toHaveLength(1);
  });
});
