import { expectClaim } from '@showtape/harness';
import { eventually, openClient, runExperiment, target, unique } from '@showtape/experiment-support';

const DATABASE = { ...target, database: 'showtape_postgres' } as const;
/** Kept between runs; each run uses its own order ids. */
const ORDERS = 'showtape_trigger_orders';
const AUDIT = 'showtape_trigger_audit';
const SAVED = 'showtape_audit';

await runExperiment('P4-triggers', 'Database triggers: an audit row per change', async (experiment) => {
  const client = openClient();
  const service = await client.databases.getService();
  await client.databases.connect(DATABASE);
  const text = { type: 'varchar', length: 60, nullable: false } as const;
  const tables = await client.databases.listTables();
  if (!tables.includes(ORDERS))
    await client.databases.createTable({
      name: ORDERS,
      columns: [
        { name: 'id', ...text, primaryKey: true },
        { name: 'status', ...text },
      ],
    });
  if (!tables.includes(AUDIT))
    await client.databases.createTable({
      name: AUDIT,
      columns: [
        { name: 'order_id', ...text },
        { name: 'note', ...text },
      ],
    });
  // Triggers belong to one connection object: writes made any other way do not run them.
  const connection = service.connection(DATABASE.database, target.env, target.product);
  const { triggers } = connection;
  const audits = async (id: string): Promise<number> =>
    connection.count({ table: AUDIT, where: { order_id: id } });
  const insert = async (id: string, status = 'new'): Promise<unknown> =>
    connection.insert({ table: ORDERS, data: { id, status } });

  await experiment.check(
    {
      name: 'an afterInsert trigger writes one audit row',
      operations: ['databases.registerTrigger', 'databases.insert'],
    },
    async () => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the persistent kind has its own check
      triggers.register(ORDERS, {
        name: 'audit-insert',
        events: ['afterInsert' as never],
        actions: [
          {
            type: 'database.insert' as never,
            table: AUDIT,
            data: { order_id: '{{record.id}}', note: 'created' },
          },
        ],
      });
      const id = unique('order');
      await insert(id);
      await eventually(async () => (await audits(id)) > 0, 5000).catch(() => undefined);
      const { data } = await connection.query({ table: AUDIT, limit: 5 });
      expectClaim(
        (await audits(id)) === 1,
        `no row for ${id}; the audit table holds ${JSON.stringify(data)}`,
      );
      return '1 audit row with the order id';
    },
  );
  await experiment.check(
    {
      name: 'a beforeInsert trigger that throws stops the insert',
      operations: ['databases.registerTrigger'],
    },
    async () => {
      // eslint-disable-next-line @typescript-eslint/no-deprecated -- the persistent kind has its own check
      triggers.register(ORDERS, {
        name: 'refuse-banned',
        events: ['beforeInsert' as never],
        condition: { field: 'status', operator: '$eq' as never, value: 'banned' },
        actions: [
          {
            type: 'custom.function' as never,
            handler: async (): Promise<never> => Promise.reject(new Error('banned')),
          },
        ],
      });
      const id = unique('order');
      const refused = await insert(id, 'banned').then(
        () => false,
        () => true,
      );
      const stored = await connection.count({ table: ORDERS, where: { id } });
      expectClaim(refused && stored === 0, `refused: ${String(refused)}, rows stored: ${String(stored)}`);
      return 'refused and not stored';
    },
  );
  await experiment.check(
    {
      name: 'a registered trigger also runs for databases.insert on the same table',
      operations: ['databases.registerTrigger', 'databases.insert'],
    },
    async () => {
      const id = unique('order');
      await client.databases.insert({ ...DATABASE, table: ORDERS, data: { id, status: 'new' } });
      await eventually(async () => (await audits(id)) > 0, 5000).catch(() => undefined);
      expectClaim((await audits(id)) === 1, `${String(await audits(id))} audit rows`);
      return '1 audit row';
    },
  );
  await experiment.check(
    {
      name: 'a trigger saved in the product runs on insert',
      operations: ['databases.createTrigger', 'databases.insert'],
      limit: 45_000,
    },
    async () => {
      const table = AUDIT;
      const existing = await triggers.list();
      if (!existing.some((trigger) => trigger.tag.endsWith(SAVED)))
        await triggers.create({
          tag: SAVED,
          name: 'ShowTape audit',
          description: 'ShowTape: P4-triggers',
          events: ['afterInsert'],
          tables: [ORDERS],
          actions: [
            {
              type: 'database.insert',
              config: { table, data: { order_id: '{{record.id}}', note: 'saved' } },
            },
          ],
          enabled: true,
        } as never);
      await eventually(async () => (await triggers.list()).length > 0);
      const fresh = openClient();
      await fresh.databases.connect(DATABASE);
      const id = unique('order');
      await fresh.databases.insert({ ...DATABASE, table: ORDERS, data: { id, status: 'new' } });
      await eventually(async () => (await audits(id)) > 0, 8000).catch(() => undefined);
      expectClaim((await audits(id)) > 0, 'saved and listed, but no audit row after 8 s');
      return 'audit row written';
    },
  );
});
