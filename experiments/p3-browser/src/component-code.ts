import { createHash } from 'node:crypto';
import { CheckBlocked, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, target, unique } from '@showtape/experiment-support';
import { ensureStorage, STORAGE } from '@showtape/p2-commerce/storage';

const COMPONENT = 'export const priceTag = (amount) => `<b class="price">${amount}</b>`;\n';

await runExperiment('E16', 'Off-label: component code served from storage', async (experiment) => {
  const client = openClient();
  const at = { ...target, storage: STORAGE };
  const fileName = `${unique('price-tag')}.js`;
  let url = '';

  await experiment.check(
    { name: 'a component bundle can be stored and fetched by URL', operations: ['storage.upload'] },
    async () => {
      await ensureStorage(client);
      const stored = await client.storage.upload({
        ...at,
        fileName,
        buffer: Buffer.from(COMPONENT),
        mimeType: 'text/javascript',
      });
      url = stored.url ?? '';
      const response = await fetch(url);
      expectClaim((await response.text()) === COMPONENT, `HTTP ${String(response.status)}`);
      return 'same bytes';
    },
  );
  const headers = async (): Promise<Headers> => {
    if (url === '') throw new CheckBlocked('nothing was stored');
    return (await fetch(url, { headers: { origin: 'https://shop.example' } })).headers;
  };
  await experiment.check(
    { name: 'browsers accept it as a module script', operations: ['storage.upload'] },
    async () => {
      const type = (await headers()).get('content-type') ?? 'none';
      const origin = (await headers()).get('access-control-allow-origin') ?? 'none';
      // Module scripts are refused without a JavaScript type, and integrity needs CORS.
      expectClaim(/javascript/.test(type) && origin !== 'none', `content-type ${type}, CORS ${origin}`);
      return `content-type ${type}, CORS ${origin}`;
    },
  );
  await experiment.check(
    {
      name: 'a changed file no longer matches the integrity hash of the release',
      operations: ['storage.upload'],
    },
    async () => {
      if (url === '') throw new CheckBlocked('nothing was stored');
      const hash = (text: string): string => createHash('sha384').update(text).digest('base64');
      const changed = Buffer.from(`${COMPONENT}// tampered\n`);
      const { url: next = '' } = await client.storage.upload({ ...at, fileName, buffer: changed });
      const served = await (await fetch(next)).text();
      const old = await (await fetch(url)).text();
      const seen = `new URL differs: ${String(next !== url)}, old URL still serves the release: ${String(old === COMPONENT)}`;
      expectClaim(hash(served) !== hash(COMPONENT) && next !== url, seen);
      return seen;
    },
  );
});
