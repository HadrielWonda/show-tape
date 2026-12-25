import {
  createDuctapeClient,
  loadLocalEnvironment,
  readDuctapeSettings,
  type Client,
} from '@showtape/platform';
import type { OrderRequest } from './order-form';

const TABLE = 'showtape_store_orders';
const DATABASE = 'showtape_postgres';

const TEXT = { type: 'varchar', length: 60, nullable: false } as const;
const NUMBER = { type: 'integer', nullable: false } as const;
const COLUMNS = [
  { name: 'reference', ...TEXT, primaryKey: true },
  { name: 'sku', ...TEXT },
  { name: 'quantity', ...NUMBER },
  { name: 'amount', ...NUMBER },
  { name: 'status', ...TEXT },
] as const;

/** Where an order is. `pending` means the provider has not confirmed the charge yet. */
export type OrderStatus = 'pending' | 'paid' | 'failed';

/** A stored order. */
export interface Order {
  readonly reference: string;
  readonly sku: string;
  readonly quantity: number;
  readonly amount: number;
  readonly status: OrderStatus;
}

interface Shop {
  readonly client: Client;
  readonly target: { readonly product: string; readonly env: string };
}

/** One connection for the whole server; Next.js reloads modules in development, so it hangs on globalThis. */
const held = globalThis as { showtapeShop?: Promise<Shop> };

/** Stores a new order. False when the reference exists, so a form sent twice makes one order. */
export async function createOrder({ reference, product, quantity, amount }: OrderRequest): Promise<boolean> {
  if (await findOrder(reference)) return false;
  const { client, target } = await shop();
  const data = { reference, sku: product.sku, quantity, amount, status: 'pending' };
  return client.databases.insert({ ...target, database: DATABASE, table: TABLE, data }).then(
    () => true,
    async (error: unknown) => {
      // Two sends at once: the primary key let one through.
      if (await findOrder(reference)) return false;
      throw error;
    },
  );
}

/** Asks the provider for the money. The order is only paid once the provider's webhook says so. */
export async function chargeOrder({ reference, amount }: OrderRequest): Promise<void> {
  const { client, target } = await shop();
  const workspace = target.product.split(':')[0] ?? '';
  const app = `${workspace}:showtape_paystack:${workspace}`;
  await client.api.run({ ...target, app, action: 'charge', input: { body: { reference, amount } } });
}

/** The order with this reference, or undefined. */
export async function findOrder(reference: string): Promise<Order | undefined> {
  const { client, target } = await shop();
  const where = { reference };
  const { data } = await client.databases.query<Order>({
    ...target,
    database: DATABASE,
    table: TABLE,
    where,
  });
  return data[0];
}

/**
 * Marks a pending order as paid when the amount is right. Safe to repeat: only the first call for a
 * reference changes anything, so duplicate webhooks do nothing.
 */
export async function markPaid(reference: string, amount: number): Promise<boolean> {
  const { client, target } = await shop();
  const { count } = await client.databases.update({
    ...target,
    database: DATABASE,
    table: TABLE,
    data: { status: 'paid' },
    where: { reference, amount, status: 'pending' },
  });
  return count === 1;
}

async function shop(): Promise<Shop> {
  held.showtapeShop ??= open().catch((error: unknown) => {
    delete held.showtapeShop;
    throw error;
  });
  return held.showtapeShop;
}

async function open(): Promise<Shop> {
  loadLocalEnvironment();
  const settings = readDuctapeSettings();
  const client = createDuctapeClient(settings, { runtimeSync: false });
  const target = { product: settings.product, env: settings.env };
  await client.databases.connect({ ...target, database: DATABASE });
  if (!(await client.databases.listTables()).includes(TABLE))
    await client.databases.createTable({ name: TABLE, columns: [...COLUMNS] });
  return { client, target };
}
