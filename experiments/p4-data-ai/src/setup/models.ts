import type { Client } from '@showtape/platform';
import { eventually, target } from '@showtape/experiment-support';
import { DOWN_PATH, GATEWAY_URL } from './groq-gateway.js';

export const SMALL = 'showtape_support_small';
export const LARGE = 'showtape_support_large';
/** A model whose provider is down, for the fallback check. */
export const DOWN = 'showtape_support_down';
/** Holds the real API key and calls Groq directly, for the check on stored keys. */
export const DIRECT = 'showtape_groq_small';
export const BUDGETED = 'showtape_groq_budgeted';

const MODELS = [
  { tag: SMALL, model: 'openai/gpt-oss-20b' },
  { tag: LARGE, model: 'openai/gpt-oss-120b' },
  { tag: DOWN, model: 'openai/gpt-oss-20b', baseUrl: `${GATEWAY_URL}${DOWN_PATH}` },
  {
    tag: DIRECT,
    model: 'openai/gpt-oss-20b',
    apiKey: process.env.GROQ_API_KEY ?? '',
    baseUrl: 'https://api.groq.com/openai',
  },
];

/**
 * Registers the models; leaves existing ones alone. Prices and daily budgets are left out, because
 * the server refuses both fields although the SDK types and validates them.
 */
export async function ensureModels(client: Client): Promise<void> {
  const existing = await client.models.fetchAll({ product: target.product });
  const missing = MODELS.filter(({ tag }) => !existing.some((found) => found.tag === tag));
  for (const { tag, model, apiKey = 'added-by-the-gateway', baseUrl = GATEWAY_URL } of missing) {
    await client.models.create({
      product: target.product,
      tag,
      name: tag,
      description: 'ShowTape: support assistant',
      provider: 'openai',
      model,
      envs: [{ slug: target.env, apiKey, baseUrl, active: true }],
    });
    await eventually(async () => (await client.models.fetch({ product: target.product, tag })).tag === tag);
  }
}
