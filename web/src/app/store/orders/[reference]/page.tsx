import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { ReactElement } from 'react';
import { findProduct, formatNaira } from '../../../../shop/catalogue';
import { isReference } from '../../../../shop/order-form';
import { findOrder, type OrderStatus } from '../../../../shop/orders';
import { Cassette } from '../../cassette';
import '../../store.css';
import { RefreshWhilePending } from './refresh-while-pending';

export const metadata: Metadata = { title: 'Your order, ShowTape', robots: { index: false } };

const MESSAGES: Readonly<Record<OrderStatus, { title: string; detail: string }>> = {
  pending: { title: 'Waiting for the payment', detail: 'This page updates by itself once it is confirmed.' },
  paid: {
    title: 'Paid. Your tapes are being packed',
    detail: 'Keep this page: its address is your receipt.',
  },
  failed: { title: 'The payment did not go through', detail: 'Nothing was charged. You can order again.' },
};

interface OrderProps {
  readonly params: Promise<{ readonly reference: string }>;
}

/** One order. The reference is a random UUID, so the address cannot be guessed. */
export default async function OrderPage({ params }: OrderProps): Promise<ReactElement> {
  const { reference } = await params;
  const order = isReference(reference) ? await findOrder(reference) : undefined;
  const product = order ? findProduct(order.sku) : undefined;
  if (!order || !product) notFound();
  const { title, detail } = MESSAGES[order.status];
  return (
    <main className="store order">
      <Cassette product={product} />
      <div>
        <h1 aria-live="polite">{title}</h1>
        <p>{detail}</p>
        <dl>
          <dt>Tapes</dt>
          <dd>
            {order.quantity} × {product.name}
          </dd>
          <dt>Total</dt>
          <dd>{formatNaira(order.amount)}</dd>
          <dt>Order</dt>
          <dd className="reference">{order.reference}</dd>
        </dl>
        <BehindTheCounter status={order.status} />
        <Link href="/store">Back to the shelf</Link>
      </div>
      {order.status === 'pending' ? <RefreshWhilePending /> : null}
    </main>
  );
}

/** What Ductape did for this order, in the words of a presenter. */
function BehindTheCounter({ status }: { readonly status: OrderStatus }): ReactElement {
  const isPaid = status === 'paid';
  return (
    <section className="counter">
      <h2>Behind the counter</h2>
      <ol>
        <li className="done">Ductape saved the order in the shop’s database.</li>
        <li className="done">Ductape asked the payment company for the money.</li>
        <li className={isPaid ? 'done' : undefined}>
          {isPaid
            ? 'The payment company confirmed, and Ductape marked the order paid.'
            : 'The shop is waiting for the payment company to confirm.'}
        </li>
      </ol>
    </section>
  );
}
