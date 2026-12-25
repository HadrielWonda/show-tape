import { findProduct, type Product } from './catalogue';

const LARGEST_QUANTITY = 20;
const REFERENCE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

/** An order as the server understood it: the price always comes from the catalogue. */
export interface OrderRequest {
  readonly reference: string;
  readonly product: Product;
  readonly quantity: number;
  readonly amount: number;
}

/**
 * Reads the buy form. Anything a browser could have altered is checked again here.
 *
 * @param form - The submitted form.
 * @returns The order, or undefined when any field is not acceptable.
 */
export function readOrderForm(form: FormData): OrderRequest | undefined {
  const field = (name: string): string => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const product = findProduct(field('sku'));
  const quantity = Number(field('quantity'));
  const reference = field('reference');
  if (!product || !isQuantity(quantity) || !REFERENCE.test(reference)) return undefined;
  return { reference, product, quantity, amount: product.price * quantity };
}

/** Whether a reference has the shape this shop hands out. */
export function isReference(text: string): boolean {
  return REFERENCE.test(text);
}

function isQuantity(value: number): boolean {
  return Number.isInteger(value) && value >= 1 && value <= LARGEST_QUANTITY;
}
