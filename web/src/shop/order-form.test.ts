import { describe, expect, it } from 'vitest';
import { readOrderForm } from './order-form';

const REFERENCE = '0b9e3a5e-6f1d-4c55-9a53-2f4f6f0a7c11';

function form(fields: Record<string, string>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries({ sku: 'C60', quantity: '2', reference: REFERENCE, ...fields }))
    data.set(name, value);
  return data;
}

describe('readOrderForm', () => {
  it('takes the price from the catalogue, whatever the browser sends', () => {
    expect(readOrderForm(form({ price: '1', amount: '1' }))?.amount).toBe(300_000);
  });

  it.each([
    ['an unknown product', { sku: 'FREE' }],
    ['zero', { quantity: '0' }],
    ['a negative quantity', { quantity: '-3' }],
    ['a fraction', { quantity: '1.5' }],
    ['too many', { quantity: '21' }],
    ['text', { quantity: 'many' }],
    ['a reference of another shape', { reference: "x'; DROP TABLE orders" }],
  ])('refuses %s', (_case, fields) => {
    expect(readOrderForm(form(fields))).toBeUndefined();
  });
});
