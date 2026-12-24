import { describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, sleep, target, unique } from '@showtape/experiment-support';

const CACHE = 'showtape_catalogue_cache';

await runExperiment('P1-cache', 'Cache: set, get, expiry and invalidation', async (experiment) => {
  const client = openClient(process.env.REDIS_URL === undefined ? {} : { redisUrl: process.env.REDIS_URL });
  const key = unique('price');
  const entry = {
    product: target.product,
    cache: CACHE,
    componentTag: 'catalogue',
    componentType: 'databases',
  };

  await experiment.check(
    {
      name: 'a cache can be created and read back',
      operations: ['cache.create', 'cache.fetch', 'cache.list'],
    },
    async () => {
      const existing: unknown = await client.caches.fetch(target.product, CACHE).catch(() => null);
      if (!existing)
        await client.caches.create({
          product: target.product,
          name: 'ShowTape catalogue',
          tag: CACHE,
          description: 'Catalogue and price cache',
          expiry: 60_000,
        });
      const listed = (await client.caches.list(target.product)).some((cache) => cache.tag === CACHE);
      expectClaim(listed, 'not listed');
      return JSON.stringify(await client.caches.fetch(target.product, CACHE));
    },
  );
  await experiment.check(
    { name: 'a value set can be read back', operations: ['cache.set', 'cache.get'] },
    async () => {
      const stored = await client.caches.set({
        ...entry,
        key,
        value: '{"price":10}',
        expiry: new Date(Date.now() + 60_000),
      });
      const read = await client.caches.get({ key });
      expectClaim(
        read.value === '{"price":10}',
        `set returned ${String(stored)}, get returned ${JSON.stringify(read)}`,
      );
      return 'same value back';
    },
  );
  await experiment.check(
    { name: 'setting the key again replaces the value', operations: ['cache.set', 'cache.get'] },
    async () => {
      await client.caches.set({
        ...entry,
        key,
        value: '{"price":12}',
        expiry: new Date(Date.now() + 60_000),
      });
      const read = await client.caches.get({ key });
      expectClaim(read.value === '{"price":12}', JSON.stringify(read));
      return 'the new price';
    },
  );
  await experiment.check(
    { name: 'clear invalidates one key', operations: ['cache.clear', 'cache.get'] },
    async () => {
      const cleared = await client.caches.clear({ key });
      const read: unknown = await client.caches.get({ key }).catch((error: unknown) => describeError(error));
      expectClaim(
        typeof read === 'string' || read === null || read === undefined,
        `clear returned ${String(cleared)}, get still returned ${JSON.stringify(read)}`,
      );
      return `after clear, get gives ${JSON.stringify(read)}`;
    },
  );
  await experiment.check(
    { name: 'a value disappears at its expiry (3 s)', operations: ['cache.set', 'cache.get'] },
    async () => {
      const brief = unique('brief');
      await client.caches.set({ ...entry, key: brief, value: 'x', expiry: new Date(Date.now() + 3000) });
      await sleep(6000);
      const read: unknown = await client.caches
        .get({ key: brief })
        .catch((error: unknown) => describeError(error));
      expectClaim(
        typeof read === 'string' || read === null || read === undefined,
        `3 s after expiry, get still returned ${JSON.stringify(read)}`,
      );
      return `after expiry, get gives ${JSON.stringify(read)}`;
    },
  );
  await experiment.check(
    {
      name: 'fetchValues, fetchDashboard and clearAll work on the whole cache',
      operations: ['cache.fetchValues', 'cache.fetchDashboard', 'cache.clearAll'],
    },
    async () => {
      await client.caches.set({
        ...entry,
        key: unique('bulk'),
        value: 'x',
        expiry: new Date(Date.now() + 60_000),
      });
      const scope = { product: target.product, cache: CACHE, env: target.env };
      const before = await client.caches.fetchValues(scope);
      const dashboard = await client.caches.fetchDashboard(scope);
      await client.caches.clearAll(scope);
      const after = await client.caches.fetchValues(scope);
      expectClaim(
        before.total > 0 && after.total === 0,
        `total before ${String(before.total)}, after clearAll ${String(after.total)}`,
      );
      return `cleared ${String(before.total)} values; dashboard ${JSON.stringify(dashboard).slice(0, 120)}`;
    },
  );
});
