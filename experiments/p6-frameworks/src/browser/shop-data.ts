import { execFile } from 'node:child_process';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { target } from '@showtape/experiment-support';

const SERVER = join(import.meta.dirname, 'server.ts');
/** Two made-up orders of two made-up customers, from experiment E13. */
export const ORDERS = { database: 'showtape_postgres', table: 'showtape_e13_orders' } as const;
export interface Order extends Record<string, unknown> {
  readonly id: string;
  readonly customer: string;
}

/** What a browser app is configured with: the publishable key, never the access key. */
export const browserConfig = {
  publishableKey: process.env.DUCTAPE_PUBLISHABLE_KEY ?? '',
  ...target,
} as const;

/** Signs a customer in on the server, as the docs require, and returns the session for the browser. */
export async function signIn(customer: string): Promise<string> {
  return askServer('sign-in', customer);
}

/** How many orders with this id are really in the database. */
export async function countOrders(id: string): Promise<number> {
  return Number(await askServer('count', id));
}

async function askServer(command: string, id: string): Promise<string> {
  const { stdout } = await promisify(execFile)(process.execPath, ['--import', 'tsx', SERVER, command, id]);
  return /^answer:(.*)$/m.exec(stdout)?.[1] ?? '';
}
