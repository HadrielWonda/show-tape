/** A product on sale. Prices are in kobo. */
export interface Product {
  readonly sku: string;
  readonly name: string;
  readonly length: string;
  readonly note: string;
  readonly price: number;
  /** Which label artwork the cassette wears. */
  readonly label: 'signal' | 'tide' | 'ferric' | 'night';
}

/** What the shop sells. */
export const CATALOGUE: readonly Product[] = [
  {
    sku: 'C60',
    name: 'Signal 60',
    length: '60 min',
    note: 'Ferric. Forgiving on old decks.',
    price: 150_000,
    label: 'signal',
  },
  {
    sku: 'C90',
    name: 'Tide 90',
    length: '90 min',
    note: 'Chrome. Quiet between songs.',
    price: 220_000,
    label: 'tide',
  },
  {
    sku: 'C46',
    name: 'Ferric 46',
    length: '46 min',
    note: 'One album, exactly.',
    price: 130_000,
    label: 'ferric',
  },
  {
    sku: 'M90',
    name: 'Night Metal 90',
    length: '90 min',
    note: 'Metal. For the mix that matters.',
    price: 480_000,
    label: 'night',
  },
];

/** The product with this SKU, or undefined. */
export function findProduct(sku: string): Product | undefined {
  return CATALOGUE.find((product) => product.sku === sku);
}

/** An amount in kobo as naira text. */
export function formatNaira(kobo: number): string {
  return `₦${(kobo / 100).toLocaleString('en-NG', { minimumFractionDigits: 0 })}`;
}
