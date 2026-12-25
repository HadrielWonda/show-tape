import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Whether Paystack signed this body: HMAC-SHA512 of the raw text with the secret key.
 *
 * @param rawBody - The request body exactly as received.
 * @param signature - The `x-paystack-signature` header.
 * @param secret - The account's secret key.
 */
export function isPaystackSignature(rawBody: string, signature: string | null, secret: string): boolean {
  const expected = Buffer.from(createHmac('sha512', secret).update(rawBody).digest('hex'));
  const received = Buffer.from(signature ?? '');
  return expected.length === received.length && timingSafeEqual(expected, received);
}
