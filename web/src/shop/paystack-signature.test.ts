import { createHmac } from 'node:crypto';
import { expect, it } from 'vitest';
import { isPaystackSignature } from './paystack-signature';

const BODY = '{"event":"charge.success"}';
const sign = (body: string, secret: string): string =>
  createHmac('sha512', secret).update(body).digest('hex');

it('accepts only a signature of this body with this secret', () => {
  expect(isPaystackSignature(BODY, sign(BODY, 'secret'), 'secret')).toBe(true);
  expect(isPaystackSignature(`${BODY} `, sign(BODY, 'secret'), 'secret')).toBe(false);
  expect(isPaystackSignature(BODY, sign(BODY, 'other'), 'secret')).toBe(false);
  expect(isPaystackSignature(BODY, null, 'secret')).toBe(false);
});
