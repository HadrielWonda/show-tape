import { describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, sleep, target, unique } from '@showtape/experiment-support';

await runExperiment('P1-product', 'Products, environments and logs', async (experiment) => {
  const client = openClient();

  await experiment.check(
    {
      name: 'the product and its three environments can be read',
      operations: ['products.fetch', 'products.list'],
    },
    async () => {
      const product = await client.product.fetch(target.product);
      const slugs = (await client.product.environments.list(target.product))
        .map((environment) => environment.slug)
        .sort();
      expectClaim(
        ['dev', 'prd', 'stg'].every((slug) => slugs.includes(slug)),
        slugs.join(),
      );
      return `product "${product.name}", environments ${slugs.join(', ')}`;
    },
  );
  await experiment.check(
    {
      name: 'an environment description can be changed and changed back',
      operations: ['products.update', 'products.fetch'],
    },
    async () => {
      const original = await client.product.environments.fetch(target.product, 'stg');
      const marker = unique('ShowTape stg');
      await client.product.environments.update(target.product, 'stg', { description: marker });
      const changed = await client.product.environments.fetch(target.product, 'stg', true);
      await client.product.environments.update(target.product, 'stg', { description: original.description });
      expectClaim(changed.description === marker, `still "${changed.description}"`);
      return 'changed, read back, restored';
    },
  );
  await experiment.check(
    { name: 'an unknown environment is reported as missing', operations: ['products.fetch'] },
    async () => {
      const answer: unknown = await client.product.environments
        .fetch(target.product, 'zzz', true)
        .catch((error: unknown) => describeError(error));
      expectClaim(typeof answer === 'string' || !answer, `returned ${JSON.stringify(answer)}`);
      return typeof answer === 'string' ? answer : 'null';
    },
  );
  await experiment.check(
    {
      name: 'creating an environment slug a second time does not duplicate or change it',
      operations: ['products.create'],
    },
    async () => {
      const before = await client.product.environments.fetch(target.product, 'dev', true);
      const answer = await client.product.environments
        .create(target.product, { env_name: 'Changed', slug: 'dev', description: 'duplicate', active: true })
        .then(() => 'resolved without an error', describeError);
      const after = (await client.product.environments.list(target.product)).filter(
        ({ slug }) => slug === 'dev',
      );
      expectClaim(
        after.length === 1 && after[0]?.env_name === before.env_name,
        `create ${answer}; dev entries now ${JSON.stringify(after.map((entry) => entry.env_name))}`,
      );
      return `create ${answer}; dev unchanged`;
    },
  );
  await experiment.check(
    { name: 'a database call shows up in the logs', operations: ['logs.init', 'logs.fetch'], limit: 45_000 },
    async () => {
      const database = { ...target, database: 'showtape_postgres' } as const;
      await client.databases.connect(database);
      await client.databases.query({ ...database, table: 'pg_tables', limit: 1 });
      await sleep(5000);
      await client.logs.init(target.product);
      const logs: unknown = await client.logs.fetch({
        component: 'product',
        tag: target.product,
        env: target.env,
        limit: 20,
      });
      const text = JSON.stringify(logs);
      expectClaim(text.includes('showtape_postgres'), `no entry names the database: ${text.slice(0, 250)}`);
      return `found; ${text.slice(0, 160)}`;
    },
  );
  await experiment.check(
    {
      name: 'productObservability answers on an authenticated client',
      operations: ['logs.productObservability'],
    },
    async () => {
      const summary: unknown = await client.logs.productObservability(target.product, { env: target.env });
      return JSON.stringify(summary).slice(0, 200);
    },
  );
});
