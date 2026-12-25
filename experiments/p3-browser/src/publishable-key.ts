import { createClient, type Ductape as BrowserClient } from '@ductape/client';
import { describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, target, unique } from '@showtape/experiment-support';

const DATABASE = 'showtape_postgres';
/** Made-up orders of two made-up customers. */
const ORDERS = 'showtape_e13_orders';
const SESSION = 'showtape_customer';

interface Attempt {
  readonly name: string;
  readonly operation: string;
  /** Resolves when the server allowed it. */
  readonly run: (browser: BrowserClient) => Promise<unknown>;
}

await runExperiment('E13', 'The publishable key alone cannot reach customer data', async (experiment) => {
  const server = openClient();
  const at = { ...target, database: DATABASE, table: ORDERS } as const;
  await setup(async () => {
    await server.databases.connect(at);
    if ((await server.databases.listTables()).includes(ORDERS)) return;
    const text = { type: 'varchar', length: 60, nullable: false } as const;
    await server.databases.createTable({
      name: ORDERS,
      columns: [
        { name: 'id', ...text, primaryKey: true },
        { name: 'customer', ...text },
      ],
    });
    const data = [
      { id: 'order_ada', customer: 'ada' },
      { id: 'order_ben', customer: 'ben' },
    ];
    await server.databases.insert({ ...at, data });
  });

  const open = (session?: string): BrowserClient =>
    createClient({
      publishableKey: process.env.DUCTAPE_PUBLISHABLE_KEY ?? '',
      ...target,
      ...(session === undefined ? {} : { session }),
    });
  const attempts = (id: string): Attempt[] => [
    {
      name: 'read the orders table',
      operation: 'databases.query',
      run: async (browser): Promise<string> => {
        const { data } = await browser.databases.query({ database: DATABASE, table: ORDERS });
        return `${String(data.length)} rows`;
      },
    },
    {
      name: 'insert an order',
      operation: 'databases.insert',
      run: async (browser) =>
        browser.databases.insert({ database: DATABASE, table: ORDERS, data: { id, customer: 'intruder' } }),
    },
    {
      name: 'list the stored files',
      operation: 'storage.list',
      run: async (browser) => browser.storage.listFiles({ storage: 'showtape_cloudinary' }),
    },
    {
      name: 'run a feature',
      operation: 'features.execute',
      run: async (browser) => browser.features.execute({ feature: 'showtape_flow_sleep', input: {} }),
    },
  ];
  const isStored = async (id: string): Promise<boolean> =>
    (await server.databases.query<{ id: string }>({ ...at })).data.some((row) => row.id === id);

  /** One check per attempt; the database, not the answer, decides whether a write happened. */
  const refuseAll = async (who: string, session?: string): Promise<void> => {
    const id = unique('intruder');
    for (const { name, operation, run } of attempts(id))
      await experiment.check(
        { name: `${who} cannot ${name}`, operations: [operation], security: true, limit: 30_000 },
        async () => {
          const outcome = await run(open(session)).then(
            (value) => ({ allowed: true, text: JSON.stringify(value).slice(0, 120) }),
            (error: unknown) => ({ allowed: false, text: describeError(error).slice(0, 160) }),
          );
          const stored = operation === 'databases.insert' && (await isStored(id));
          expectClaim(!outcome.allowed && !stored, `allowed: ${outcome.text}; row stored: ${String(stored)}`);
          return `refused: ${outcome.text}`;
        },
      );
  };
  await refuseAll('the publishable key without a session');
  await refuseAll('a made-up session token', `${SESSION}:not.a.token`);

  const customer = async (id: string): Promise<string> => {
    const data = { customerId: id, email: `${id}@example.com` };
    const { token } = await server.sessions.start({ ...target, tag: SESSION, data });
    return token.startsWith(`${SESSION}:`) ? token : `${SESSION}:${token}`;
  };
  const ada = await setup(async () => customer('ada'));
  const read = async (): Promise<string[]> => {
    const query = { database: DATABASE, table: ORDERS };
    return (await open(ada).databases.query<{ customer: string }>(query)).data.map((row) => row.customer);
  };
  await experiment.check(
    { name: 'control: a signed-in customer can use the browser SDK', operations: ['databases.query'] },
    async () => {
      const seen = await read();
      return `${String(seen.length)} rows`;
    },
  );
});
