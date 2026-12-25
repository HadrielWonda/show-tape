/** What an invoice shows. Amounts are in the currency's smallest unit. */
export interface Invoice {
  readonly number: string;
  readonly buyer: string;
  readonly currency: string;
  readonly lines: readonly { readonly name: string; readonly quantity: number; readonly unitPrice: number }[];
}

const PAGE = '[0 0 595 842]';
const LINE_HEIGHT = 20;

/**
 * Renders a one-page PDF with the built-in Helvetica font, so no PDF library is needed.
 *
 * @param invoice - What to print. Characters outside Latin-1 become `?`.
 */
export function renderInvoice(invoice: Invoice): Buffer {
  const content = `BT /F1 12 Tf ${String(LINE_HEIGHT)} TL 60 780 Td ${textLines(invoice)
    .map((line) => `(${escapeText(line)}) Tj T*`)
    .join(' ')} ET`;
  return assemble([
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox ${PAGE} /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>`,
    `<< /Length ${String(content.length)} >>\nstream\n${content}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  ]);
}

/** The invoice total in the smallest unit. */
export function totalOf(invoice: Invoice): number {
  return invoice.lines.reduce((sum, line) => sum + line.quantity * line.unitPrice, 0);
}

function textLines(invoice: Invoice): string[] {
  const money = (amount: number): string => `${invoice.currency} ${(amount / 100).toFixed(2)}`;
  return [
    `Invoice ${invoice.number}`,
    `Billed to: ${invoice.buyer}`,
    '',
    ...invoice.lines.map((line) => `${String(line.quantity)} x ${line.name}  ${money(line.unitPrice)}`),
    '',
    `Total: ${money(totalOf(invoice))}`,
  ];
}

function escapeText(text: string): string {
  return text.replace(/[^\x20-\x7e\xa0-\xff]/g, '?').replace(/[\\()]/g, '\\$&');
}

/** Numbers the objects and writes the cross-reference table with their byte offsets. */
function assemble(objects: readonly string[]): Buffer {
  let body = '%PDF-1.4\n';
  const offsets = objects.map((object, index) => {
    const offset = body.length;
    body += `${String(index + 1)} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const size = String(objects.length + 1);
  const table = offsets.map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`).join('');
  const trailer = `trailer\n<< /Size ${size} /Root 1 0 R >>\nstartxref\n${String(body.length)}\n%%EOF\n`;
  return Buffer.from(`${body}xref\n0 ${size}\n0000000000 65535 f \n${table}${trailer}`, 'latin1');
}
