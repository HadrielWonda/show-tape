import { describeError, expectClaim, expectRefusal } from '@showtape/harness';
import { eventually, openClient, runExperiment, target } from '@showtape/experiment-support';

const TAG = 'showtape_vectors';
/** Hand-made: [music, video, storage]. Similar products point the same way. */
const PRODUCTS = [
  { id: 'cassette', values: [0.9, 0.1, 0.2], metadata: { name: 'Blank cassette', price: 1500 } },
  { id: 'vinyl', values: [0.95, 0, 0.1], metadata: { name: 'Vinyl record', price: 9000 } },
  { id: 'vhs', values: [0.1, 0.95, 0.2], metadata: { name: 'VHS tape', price: 2500 } },
  { id: 'shelf', values: [0.1, 0.1, 0.95], metadata: { name: 'Tape shelf', price: 12_000 } },
];

await runExperiment('P4-vectors', 'Vectors: product search', async (experiment) => {
  const client = openClient();
  const at = { ...target, tag: TAG };
  const named = { ...target, vector: TAG };
  const definition = (type: string, tag: string): never =>
    ({
      product: target.product,
      tag,
      name: `ShowTape ${type}`,
      description: 'ShowTape: product search',
      type,
      dimensions: 3,
      metric: 'cosine',
      envs: [
        { slug: target.env, endpoint: process.env.DATABASE_URL, index: 'showtape_products', active: true },
      ],
    }) as never;

  await experiment.check(
    {
      name: 'pgvector, which the SDK lists as a type, can be registered and connected',
      operations: ['vectors.create', 'vectors.connect'],
      limit: 45_000,
    },
    async () => {
      const tag = 'showtape_pgvector';
      const existing = await client.vector.fetch({ product: target.product, tag }).catch(() => null);
      if (!(existing as unknown)) await client.vector.create(definition('pgvector', tag));
      await client.vector.connect({ ...target, vector: tag });
      return 'connected';
    },
  );
  const ready = await experiment.check(
    {
      name: 'the memory provider can be registered and connected',
      operations: ['vectors.create', 'vectors.connect'],
      limit: 45_000,
    },
    async () => {
      const existing = await client.vector.fetch({ product: target.product, tag: TAG }).catch(() => null);
      if (!(existing as unknown)) await client.vector.create(definition('memory', TAG));
      await eventually(async () => {
        await client.vector.connect(named);
        return true;
      });
      return 'connected';
    },
  );
  if (!ready) return;

  await experiment.check(
    { name: 'search ranks the closest products first', operations: ['vectors.upsert', 'vectors.query'] },
    async () => {
      await client.vector.upsert({ ...at, vectors: PRODUCTS });
      const { matches } = await client.vector.query({
        ...at,
        vector: [1, 0, 0.1],
        topK: 2,
        includeMetadata: true,
      });
      const seen = matches.map((match) => `${match.id} ${match.score.toFixed(3)}`).join(', ');
      expectClaim(matches.map((match) => match.id).join() === 'vinyl,cassette', seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'a metadata filter limits the search', operations: ['vectors.query'] },
    async () => {
      const filter = { field: 'price', operator: '$lt', value: 5000 } as const;
      const { matches } = await client.vector.query({ ...at, vector: [1, 0, 0.1], topK: 4, filter });
      const seen = matches.map((match) => match.id).join();
      expectClaim(seen === 'cassette,vhs', `price < 5000 gave ${seen}`);
      return seen;
    },
  );
  await experiment.check(
    { name: 'a vector with the wrong number of dimensions is refused', operations: ['vectors.upsert'] },
    async () =>
      describeError(
        await expectRefusal(
          async () => client.vector.upsert({ ...at, vectors: [{ id: 'bad', values: [1, 2] }] }),
          '2 values where 3 are declared',
        ),
      ),
  );
  await experiment.check(
    { name: 'deleteByIds removes a product from the results', operations: ['vectors.deleteByIds'] },
    async () => {
      await client.vector.deleteByIds({ ...named, ids: ['vinyl'] });
      const { matches } = await client.vector.query({ ...at, vector: [1, 0, 0.1], topK: 4 });
      expectClaim(!matches.some((match) => match.id === 'vinyl'), 'still found');
      return 'gone';
    },
  );
});
