'use client';

import type { ReactElement } from 'react';
import { useFormStatus } from 'react-dom';

/** Buys, and shows that the order is on its way. */
export function BuyButton({ name }: { readonly name: string }): ReactElement {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} aria-label={`Buy ${name}`}>
      {pending ? 'Ordering' : 'Buy'}
    </button>
  );
}
