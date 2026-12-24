import type { Client } from '@showtape/platform';
import { target } from '@showtape/experiment-support';
import type { FeatureSchema } from '../features/payment-features.js';

/** Creates a `FeatureBuilder` feature, or replaces the published one. */
export async function publishFeature(client: Client, feature: FeatureSchema): Promise<void> {
  const existing = await client.feature.fetch(feature.tag, target.product).catch(() => null);
  if (existing) {
    await client.feature.update(feature.tag, target.product, feature);
    return;
  }
  await client.feature.create(target.product, feature);
}
