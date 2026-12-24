import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { paystackSignature } from '@showtape/mocks';
import { PaystackReceiver, type ChargeEvent } from './paystack-receiver.js';

const BODY = JSON.stringify({ event: 'charge.success', data: { reference: 'order_1', amount: 100 } });
const sign = paystackSignature('test-secret');

describe('PaystackReceiver', () => {
  let receiver: PaystackReceiver;
  let url: string;
  let received: ChargeEvent[];

  beforeEach(async () => {
    received = [];
    receiver = new PaystackReceiver('test-secret');
    receiver.handler = async (event): Promise<void> => {
      received.push(event);
      return Promise.resolve();
    };
    url = await receiver.start();
  });
  afterEach(async () => receiver.stop());

  const post = async (body: string, headers: Record<string, string>): Promise<number> =>
    (await fetch(url, { method: 'POST', headers, body })).status;

  it('hands a signed event on', async () => {
    expect(await post(BODY, sign(BODY))).toBe(200);
    expect(received.map((event) => event.data.reference)).toEqual(['order_1']);
  });

  it.each([
    ['no signature', {}],
    ['a signature for another body', sign('{}')],
    ['a signature with another secret', paystackSignature('other')(BODY)],
  ])('refuses %s', async (_case, headers) => {
    expect(await post(BODY, headers)).toBe(401);
    expect(received).toHaveLength(0);
  });

  it('answers 500 when processing fails, so the provider retries', async () => {
    receiver.handler = async (): Promise<void> => Promise.reject(new Error('database down'));
    expect(await post(BODY, sign(BODY))).toBe(500);
    expect(receiver.errors).toEqual(['database down']);
  });
});
