import { describe, expect, it } from 'vitest';
import { renderInvoice, totalOf, type Invoice } from './invoice-pdf.js';

const INVOICE: Invoice = {
  number: 'INV-1',
  buyer: 'Ada (Lagos)',
  currency: 'NGN',
  lines: [
    { name: 'Tape', quantity: 2, unitPrice: 150_050 },
    { name: 'Reel €', quantity: 1, unitPrice: 5 },
  ],
};

describe('renderInvoice', () => {
  const text = renderInvoice(INVOICE).toString('latin1');

  it('prints the total of all lines', () => {
    expect(totalOf(INVOICE)).toBe(300_105);
    expect(text).toContain('(Total: NGN 3001.05) Tj');
  });

  it('escapes what would break a PDF string and replaces what the font lacks', () => {
    expect(text).toContain('Ada \\(Lagos\\)');
    expect(text).toContain('Reel ?');
  });

  it('points every cross-reference at the start of its object', () => {
    const offsets = [...text.matchAll(/^(\d{10}) 00000 n/gm)].map((match) => Number(match[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => {
      expect(text.slice(offset)).toMatch(new RegExp(`^${String(index + 1)} 0 obj`));
    });
    expect(text.slice(Number(/startxref\n(\d+)/.exec(text)?.[1]))).toMatch(/^xref/);
  });
});
