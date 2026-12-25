import { markPaid } from '../../../../shop/orders';
import { isPaystackSignature } from '../../../../shop/paystack-signature';

interface PaystackEvent {
  readonly event?: string;
  readonly data?: { readonly reference?: string; readonly amount?: number };
}

/** Receives Paystack's events. Any answer but 200 makes the provider send the event again. */
export async function POST(request: Request): Promise<Response> {
  const rawBody = await request.text();
  const secret = process.env.PAYSTACK_SECRET_KEY ?? '';
  const signature = request.headers.get('x-paystack-signature');
  if (secret === '' || !isPaystackSignature(rawBody, signature, secret))
    return new Response(null, { status: 401 });
  const charge = readCharge(rawBody);
  if (charge) await markPaid(charge.reference, charge.amount);
  return new Response(null, { status: 200 });
}

/** The paid reference and amount, or undefined for any other event. */
function readCharge(rawBody: string): { reference: string; amount: number } | undefined {
  const { event, data } = JSON.parse(rawBody) as PaystackEvent;
  if (event !== 'charge.success' || !data?.reference || !data.amount) return undefined;
  return { reference: data.reference, amount: data.amount };
}
