import { createRequire } from 'node:module';
import { CheckBlocked, expectClaim } from '@showtape/harness';
import {
  eventually,
  openClient,
  runExperiment,
  setup,
  sleep,
  target,
  unique,
} from '@showtape/experiment-support';
import { messaging, MockServer, paystack } from '@showtape/mocks';
import { DATABASE, ORDERS } from './names.js';
import { ShopApp, type Reply } from './shop-app.js';

/** P6-nestjs: a small NestJS shop that uses Ductape through @ductape/nestjs. */
const { version } = createRequire(import.meta.url)('@ductape/nestjs/package.json') as { version: string };
/** Generous, because a slow connection is not a failure of the package. */
const LIMIT = 240_000;
const show = ({ status, body }: Reply): string => `${String(status)} ${JSON.stringify(body).slice(0, 160)}`;

const identity = { id: 'P6-nestjs', sdk: 'typescript', sdkVersion: `nestjs ${version}` } as const;
await runExperiment(identity, 'NestJS: a shop built with decorators and handles', async (experiment) => {
  const bank = new MockServer(paystack());
  const primary = new MockServer(messaging('email'));
  const backup = new MockServer(messaging('email'));
  await Promise.all([bank.start(4101), primary.start(4103), backup.start(4104)]);
  const server = openClient();
  const at = { ...target, database: DATABASE, table: ORDERS } as const;
  const app = await setup(async () => ShopApp.start());
  const charges = (reference: string): number => bank.ledger.effects('charge', reference).length;
  const sent = (to: string): number[] =>
    [primary, backup].map((mock) => mock.ledger.effects('email', to).length);

  await experiment.check(
    { name: '@Api on a route charges the customer', operations: [], limit: LIMIT },
    async () => {
      const reference = unique('nest');
      const reply = await app.post('shop/charge', { reference, amount: 1000 });
      expectClaim(
        reply.status < 300 && charges(reference) === 1,
        `${show(reply)}; charges: ${String(charges(reference))}`,
      );
      return show(reply);
    },
  );
  await experiment.check(
    { name: '@Api on a service method charges the customer, as in the docs', operations: [], limit: LIMIT },
    async () => {
      const reference = unique('nest');
      const reply = await app.post('shop/charge-in-service', { reference, amount: 1000 });
      const seen = `answered ${show(reply)}; charges: ${String(charges(reference))}`;
      expectClaim(charges(reference) === 1, seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'an event produced on a route reaches @Events.Consumer', operations: [], limit: LIMIT },
    async () => {
      const order = unique('nest');
      const reply = await app.post('shop/announce', { order });
      await eventually(async () => Promise.resolve(app.service.paid.includes(order)), 60_000).catch(
        () => undefined,
      );
      await sleep(1000);
      const times = app.service.paid.filter((paid) => paid === order).length;
      expectClaim(times === 1, `${show(reply)}; received ${String(times)} times`);
      return 'received once';
    },
  );
  await experiment.check(
    {
      name: '@Events.Produce on a service method sends the event, as in the docs',
      operations: [],
      limit: LIMIT,
    },
    async () => {
      const order = unique('nest');
      const reply = await app.post('shop/announce-in-service', { order });
      await eventually(async () => Promise.resolve(app.service.paid.includes(order)), 30_000).catch(
        () => undefined,
      );
      expectClaim(app.service.paid.includes(order), `answered ${show(reply)}; never received`);
      return 'received';
    },
  );
  const order = { id: unique('nest'), customer: 'nest' };
  await experiment.check(
    { name: 'a database handle saves and reads an order', operations: [], limit: LIMIT },
    async () => {
      const reply = await app.post('shop/orders', order);
      const { data } = await server.databases.query<{ id: string }>({ ...at, where: { id: order.id } });
      expectClaim(data.length === 1 && JSON.stringify(reply.body).includes(order.id), show(reply));
      return 'saved, and read back through the SDK';
    },
  );
  await experiment.check(
    { name: '@Env sends the handle to another environment', operations: [], limit: LIMIT },
    async () => {
      const [dev, stg] = [
        await app.get(`shop/orders/${order.id}`),
        await app.get(`staging/orders/${order.id}`),
      ];
      const seen = `dev ${show(dev)}; stg ${show(stg)}`;
      const isInDev = JSON.stringify(dev.body).includes(order.id);
      // The test table exists in dev only, so staging must say that it has no such table.
      expectClaim(isInDev && JSON.stringify(stg.body).includes('does not exist'), seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'requests for two environments at once do not mix', operations: [], limit: LIMIT },
    async () => {
      const replies = await Promise.all(
        Array.from({ length: 10 }, async (_, index) =>
          app.get(`${index % 2 === 0 ? 'shop' : 'staging'}/orders/${order.id}`),
        ),
      );
      const hits = replies.map((reply) => JSON.stringify(reply.body).includes(order.id));
      const wrong = hits.filter((isHit, index) => isHit !== (index % 2 === 0)).length;
      expectClaim(wrong === 0, `${String(wrong)} of 10 answered from the wrong environment or failed`);
      return '10 of 10 right';
    },
  );
  await experiment.check(
    { name: 'a cache handle stores and reads a value', operations: [], limit: LIMIT },
    async () => {
      const key = unique('nest');
      await app.post('shop/remember', { key, value: '{"price":10}' });
      await sleep(3000); // A value can take a moment to be readable, with the plain SDK too.
      const reply = await app.get(`shop/recall/${key}`);
      expectClaim(JSON.stringify(reply.body).includes('price'), show(reply));
      return 'stored, and read back';
    },
  );
  await experiment.check(
    { name: 'a session starts and verifies', operations: [], limit: LIMIT },
    async () => {
      const started = await app.post('shop/sign-in', { customerId: 'ada', email: 'ada@example.com' });
      const { token = '' } = (started.body ?? {}) as { token?: string };
      const verified = await app.post('shop/who', { token });
      const refused = await app.post('shop/who', { token: `${token}x` });
      const isRight =
        JSON.stringify(verified.body).includes('ada') && !JSON.stringify(refused.body).includes('ada');
      expectClaim(
        isRight,
        `start ${String(started.status)}; verify ${show(verified)}; changed token ${show(refused)}`,
      );
      return `verified as ada; a changed token is refused in the answer itself: ${show(refused)}`;
    },
  );
  await experiment.check({ name: '@Quota.Run sends one email', operations: [], limit: LIMIT }, async () => {
    const to = `${unique('nest')}@example.com`;
    const reply = await app.post('shop/email-split', { to, text: 'Paid' });
    const [first = 0, second = 0] = sent(to);
    expectClaim(first + second === 1, `${show(reply)}; primary,backup: ${sent(to).join()}`);
    return `primary,backup: ${sent(to).join()}`;
  });
  await experiment.check(
    { name: '@RateLimit answers 429 over the limit', operations: [], limit: LIMIT },
    async () => {
      const customer = unique('nest');
      const replies = await Promise.all(
        Array.from({ length: 10 }, async () => app.post('shop/limited', { customer })),
      );
      const codes = replies
        .map(({ status }) => status)
        .sort((first, second) => first - second)
        .join(',');
      const last = replies.find(({ status }) => status !== 201);
      if (codes.includes('503')) throw new CheckBlocked(`Redis did not answer in time: ${codes}`);
      expectClaim(codes.includes('201') && codes.includes('429'), `${codes}; ${last ? show(last) : ''}`);
      return `${codes}; retry after ${last?.headers.get('retry-after') ?? '?'} s`;
    },
  );
  await app.stop();
  await Promise.all([bank.stop(), primary.stop(), backup.stop()]);
});
