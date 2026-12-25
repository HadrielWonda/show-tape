'use server';

import { redirect } from 'next/navigation';
import { readOrderForm } from '../../shop/order-form';
import { chargeOrder, createOrder } from '../../shop/orders';

/** Places an order and asks for the money. Sending the same form twice shows the first order. */
export async function buy(form: FormData): Promise<never> {
  const order = readOrderForm(form);
  if (!order) redirect('/store?problem=form');
  const isNew = await createOrder(order);
  if (isNew)
    await chargeOrder(order).catch((error: unknown) => {
      // The charge may still have gone through, so the order stays pending until a webhook settles it.
      console.error('charge not confirmed', order.reference, error instanceof Error ? error.message : error);
    });
  redirect(`/store/orders/${order.reference}`);
}
