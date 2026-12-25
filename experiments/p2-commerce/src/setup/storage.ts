import type { Client } from '@showtape/platform';
import { target } from '@showtape/experiment-support';

export const STORAGE = 'showtape_cloudinary';

/** Registers Cloudinary, read from CLOUDINARY_URL, as Ductape storage; leaves an existing one alone. */
export async function ensureStorage(client: Client): Promise<void> {
  const existing = await client.storage.fetch(target.product, STORAGE).catch(() => null);
  if (existing) return;
  const { username, password, hostname } = new URL(process.env.CLOUDINARY_URL ?? '');
  await client.storage.create({
    product: target.product,
    name: 'ShowTape Cloudinary',
    tag: STORAGE,
    description: 'ShowTape: invoices and design tokens',
    envs: [
      {
        slug: target.env,
        type: 'cloudinary',
        config: { cloudName: hostname, apiKey: username, apiSecret: password, folder: 'showtape' },
      },
    ],
  } as never);
}
