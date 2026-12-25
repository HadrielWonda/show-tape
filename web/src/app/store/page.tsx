import { randomUUID } from 'node:crypto';
import type { Metadata } from 'next';
import type { ReactElement } from 'react';
import { CATALOGUE, formatNaira } from '../../shop/catalogue';
import { buy } from './actions';
import { BuyButton } from './buy-button';
import { Cassette } from './cassette';
import './store.css';

export const metadata: Metadata = { title: 'Blank tapes, ShowTape' };
export const dynamic = 'force-dynamic';

interface StoreProps {
  readonly searchParams: Promise<{ readonly problem?: string }>;
}

/** The shelf. Every form carries its own order reference, which is what stops a double order. */
export default async function StorePage({ searchParams }: StoreProps): Promise<ReactElement> {
  const { problem } = await searchParams;
  return (
    <main className="store">
      <header className="store-head">
        <h1>Blank tapes for the mix you still owe someone</h1>
        <p>Four tapes, sealed. Payments here are pretend: no real money moves.</p>
      </header>
      {problem === 'form' ? (
        <p className="notice" role="alert">
          That order could not be read. Choose between 1 and 20 tapes and try again.
        </p>
      ) : null}
      <ul className="shelf">
        {CATALOGUE.map((product) => (
          <li key={product.sku} className="tape-card">
            <Cassette product={product} />
            <h2>{product.name}</h2>
            <p className="tape-note">
              {product.length}. {product.note}
            </p>
            <form action={buy} className="tape-buy">
              <input type="hidden" name="sku" value={product.sku} />
              <input type="hidden" name="reference" value={randomUUID()} />
              <strong>{formatNaira(product.price)}</strong>
              <label>
                <span className="visually-hidden">How many {product.name}</span>
                <input type="number" name="quantity" defaultValue={1} min={1} max={20} required />
              </label>
              <BuyButton name={product.name} />
            </form>
          </li>
        ))}
      </ul>
    </main>
  );
}
