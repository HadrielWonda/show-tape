import { createClient } from '@ductape/client';
import { CheckBlocked, describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, sleep, target } from '@showtape/experiment-support';

const DATABASE = 'showtape_postgres';
const TOKENS = 'showtape_design_tokens';
const LIMIT = 2000;
/** The SDK's other default; with a publishable key it picks an address that answers 404. */
const REALTIME = 'wss://realtime.ductape.app';

await runExperiment('E14', 'Off-label: a design token changes in every open app', async (experiment) => {
  const server = openClient();
  const at = { ...target, database: DATABASE, table: TOKENS } as const;
  await setup(async () => {
    await server.databases.connect(at);
    if ((await server.databases.listTables()).includes(TOKENS)) return;
    const text = { type: 'varchar', length: 60, nullable: false } as const;
    await server.databases.createTable({
      name: TOKENS,
      columns: [
        { name: 'name', ...text, primaryKey: true },
        { name: 'value', ...text },
      ],
    });
    await server.databases.insert({ ...at, data: { name: 'accent', value: '#d9480f' } });
  });
  const { token } = await setup(async () =>
    server.sessions.start({
      ...target,
      tag: 'showtape_customer',
      data: { customerId: 'designer', email: 'designer@example.com' },
    }),
  );
  const session = token.startsWith('showtape_customer:') ? token : `showtape_customer:${token}`;
  const publishableKey = process.env.DUCTAPE_PUBLISHABLE_KEY ?? '';
  const connects = async (options: object): Promise<string> =>
    createClient({ publishableKey, ...target, session, ...options })
      .connect()
      .then(() => 'connected', describeError);
  const browser = createClient({ publishableKey, ...target, session, wsUrl: REALTIME });
  const arrivals: { at: number; text: string }[] = [];

  await experiment.check(
    { name: 'the browser SDK connects with its default address', operations: ['databases.subscribe'] },
    async () => {
      const outcome = await connects({});
      expectClaim(outcome === 'connected', outcome);
      return outcome;
    },
  );
  const connected = await experiment.check(
    { name: 'the browser SDK connects to realtime.ductape.app', operations: ['databases.subscribe'] },
    async () => {
      await browser.connect().catch((error: unknown) => {
        throw new Error(describeError(error));
      });
      await browser.databases.connect({ database: DATABASE });
      browser.databases.subscribe({ table: TOKENS }, (change) => {
        arrivals.push({ at: Date.now(), text: JSON.stringify(change) });
      });
      await sleep(2000);
      return 'connected and subscribed';
    },
  );
  await experiment.check(
    {
      name: `E14: a changed token reaches an open client within ${String(LIMIT)} ms`,
      operations: ['databases.subscribe', 'databases.update'],
      limit: 40_000,
    },
    async () => {
      if (!connected) throw new CheckBlocked('no realtime connection');
      const value = `#${Math.floor(Math.random() * 0xffffff)
        .toString(16)
        .padStart(6, '0')}`;
      const changed = Date.now();
      await server.databases.update({ ...at, data: { value }, where: { name: 'accent' } });
      await sleep(8000);
      const arrival = arrivals.find((one) => one.text.includes(value));
      const seen = arrival
        ? `${String(arrival.at - changed)} ms`
        : `nothing in 8 s (${String(arrivals.length)} other events)`;
      expectClaim(arrival !== undefined && arrival.at - changed <= LIMIT, seen);
      return seen;
    },
  );
});
