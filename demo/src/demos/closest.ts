import { eventually, target } from '@showtape/experiment-support';
import type { Stage } from '../stage/stage.js';
import { type Demo, type Tell } from '../story.js';

const TAG = 'showtape_vectors';
/** Each tape as [warmth, quietness, length], from 0 to 1. */
const TAPES = [
  { id: 'signal', values: [0.9, 0.3, 0.5], metadata: { name: 'Signal 60' } },
  { id: 'tide', values: [0.4, 0.9, 0.9], metadata: { name: 'Tide 90' } },
  { id: 'ferric', values: [0.9, 0.2, 0.2], metadata: { name: 'Ferric 46' } },
  { id: 'night', values: [0.2, 0.9, 0.7], metadata: { name: 'Night Metal 90' } },
];
const MOODS: Readonly<Record<string, readonly number[]>> = {
  'Road trip': [0.8, 0.3, 0.9],
  'Late-night jazz': [0.2, 1, 0.5],
  'One album for a friend': [1, 0.2, 0.1],
};

/** Finds the tape nearest to a mood, instead of matching words. */
export function closestDemo({ client }: Stage): Demo {
  const run = async (tell: Tell, input: string): Promise<string> => {
    const mood = input in MOODS ? input : 'Road trip';
    const vector = [...(MOODS[mood] ?? [])];
    tell('Each tape is described by numbers: how warm, how quiet, how long.');
    const { matches } = await client.vector.query({
      ...target,
      tag: TAG,
      vector,
      topK: 3,
      includeMetadata: true,
    });
    for (const match of matches) tell(`${nameOf(match)}: ${(match.score * 100).toFixed(0)}% alike.`);
    const [best] = matches;
    if (!best) throw new Error('Nothing was found.');
    return `For “${mood}”, the closest is ${nameOf(best)}.`;
  };
  const prepare = async (): Promise<void> => {
    const existing: unknown = await client.vector
      .fetch({ product: target.product, tag: TAG })
      .catch(() => null);
    if (!existing) await client.vector.create(definition());
    await eventually(async () => {
      await client.vector.connect({ ...target, vector: TAG });
      return true;
    });
    await client.vector.upsert({ ...target, tag: TAG, vectors: TAPES });
  };
  return { id: 'closest', needs: [], prepare, run };
}

function nameOf({ metadata }: { readonly metadata?: Record<string, unknown> }): string {
  return String(metadata?.name);
}

function definition(): never {
  return {
    product: target.product,
    tag: TAG,
    name: 'ShowTape memory',
    description: 'ShowTape: product search',
    type: 'memory',
    dimensions: 3,
    metric: 'cosine',
    envs: [{ slug: target.env, index: 'showtape_products', active: true }],
  } as never;
}
