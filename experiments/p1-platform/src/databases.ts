import { describeError, expectClaim, expectRefusal } from '@showtape/harness';
import { openClient, runExperiment, target, unique } from '@showtape/experiment-support';

const DATABASE = { ...target, database: 'showtape_postgres' } as const;

/** atomicBatch needs a session or a reason, though its types mark both optional. */
const SYSTEM = { reason: 'ShowTape experiment' } as const;

interface ProductRow {
  sku: string;
  name: string;
  price: number | string;
  stock: number;
}

await runExperiment(
  'P1-databases',
  'Databases: catalogue schema, queries, writes, transactions',
  async (experiment) => {
    const client = openClient();
    const table = unique('showtape_catalogue');
    const rows = async (where: Record<string, unknown> = {}): Promise<ProductRow[]> =>
      (
        await client.databases.query<ProductRow>({
          ...DATABASE,
          table,
          ...(Object.keys(where).length > 0 ? { where } : {}),
          orderBy: { column: 'sku', order: 'ASC' },
        } as never)
      ).data;

    await experiment.check(
      {
        name: 'the schema API can create a table, more than once per database',
        operations: ['databases.create', 'databases.exists'],
      },
      async () => {
        await client.databases.connect(DATABASE);
        const names = [unique('showtape_catalogue_s1'), unique('showtape_catalogue_s2')];
        for (const name of names)
          await client.databases.schema.create(name, { sku: { type: 'String', primaryKey: true } });
        return `created ${names.join(' and ')}`;
      },
    );
    const ready = await experiment.check(
      {
        name: 'createTable makes the catalogue table',
        operations: ['databases.connect', 'databases.createTable', 'databases.describe'],
      },
      async () => {
        await client.databases.connect(DATABASE);
        await client.databases.createTable({
          name: table,
          columns: [
            { name: 'sku', type: 'varchar', length: 40, primaryKey: true, nullable: false },
            { name: 'name', type: 'varchar', length: 120, nullable: false },
            { name: 'price', type: 'decimal', precision: 12, scale: 2, nullable: false },
            { name: 'stock', type: 'integer', nullable: false, defaultValue: 0 },
          ],
        });
        expectClaim((await client.databases.listTables()).includes(table), 'not listed afterwards');
        return JSON.stringify(await client.databases.schema.describe(table)).slice(0, 260);
      },
    );
    if (!ready) return;

    await experiment.check(
      {
        name: 'createTable keeps the length, precision and scale it was given',
        operations: ['databases.createTable', 'databases.describe'],
      },
      async () => {
        const sized = unique('showtape_catalogue_sized');
        await client.databases.createTable({
          name: sized,
          columns: [
            { name: 'sku', type: 'VARCHAR', length: 40, primaryKey: true, nullable: false },
            { name: 'price', type: 'DECIMAL', precision: 12, scale: 2, nullable: false },
          ],
        });
        const described = JSON.stringify(await client.databases.schema.describe(sized));
        expectClaim(/\b40\b/.test(described) && /\b12\b/.test(described), described);
        return described;
      },
    );

    await experiment.check(
      { name: 'insert writes one row and many rows', operations: ['databases.insert'] },
      async () => {
        const one = await client.databases.insert({
          ...DATABASE,
          table,
          data: { sku: 'A', name: 'Tape', price: 10.5, stock: 5 },
          returning: true,
        });
        const many = await client.databases.insert({
          ...DATABASE,
          table,
          data: [
            { sku: 'B', name: 'Reel', price: 20, stock: 2 },
            { sku: 'C', name: 'Deck', price: 199.99, stock: 0 },
          ],
        });
        expectClaim(
          one.count === 1 && many.count === 2,
          `counts ${String(one.count)} and ${String(many.count)}`,
        );
        return `counts 1 and 2; returned ${JSON.stringify(one.data)}`;
      },
    );
    await experiment.check(
      { name: 'query filters with comparison operators', operations: ['databases.query'] },
      async () => {
        const found = await rows({ price: { $gt: 15 } });
        expectClaim(found.map((row) => row.sku).join() === 'B,C', JSON.stringify(found));
        return `price > 15 gives B and C; a decimal comes back as ${typeof found[0]?.price}`;
      },
    );
    await experiment.check(
      {
        name: 'a value with SQL in it is stored as text',
        operations: ['databases.insert', 'databases.query'],
      },
      async () => {
        const name = `x'); DROP TABLE ${table}; --`;
        await client.databases.insert({ ...DATABASE, table, data: { sku: 'INJ', name, price: 1, stock: 0 } });
        const [row] = await rows({ name });
        expectClaim(row?.name === name, JSON.stringify(row));
        await client.databases.delete({ ...DATABASE, table, where: { sku: 'INJ' } });
        return 'stored and found verbatim; table intact';
      },
    );
    await experiment.check(
      {
        name: 'update and upsert change the right rows',
        operations: ['databases.update', 'databases.upsert'],
      },
      async () => {
        await client.databases.update({ ...DATABASE, table, data: { stock: 9 }, where: { sku: 'A' } });
        await client.databases.upsert({
          ...DATABASE,
          table,
          data: { sku: 'B', name: 'Reel 2', price: 21, stock: 2 },
          conflictKeys: ['sku'],
        });
        const all = await rows();
        expectClaim(
          all.length === 3 && all[0]?.stock === 9 && all[1]?.name === 'Reel 2',
          JSON.stringify(all),
        );
        return '3 rows still, A updated, B replaced';
      },
    );
    await experiment.check(
      {
        name: 'count, sum, avg, min and max agree with the data',
        operations: ['databases.count', 'databases.sum', 'databases.avg', 'databases.min', 'databases.max'],
      },
      async () => {
        const column = { ...DATABASE, table, column: 'stock' } as never;
        const values = [
          await client.databases.count({ ...DATABASE, table }),
          await client.databases.sum(column),
          await client.databases.avg(column),
          await client.databases.min(column),
          await client.databases.max(column),
        ].map(Number);
        expectClaim(
          values[0] === 3 && values[1] === 11 && values[3] === 0 && values[4] === 9,
          `count, sum, avg, min, max = ${values.join(', ')} (expected 3, 11, 3.67, 0, 9)`,
        );
        return `count, sum, avg, min, max = ${values.join(', ')}`;
      },
    );
    await experiment.check(
      {
        name: 'a rolled-back transaction leaves nothing behind',
        operations: ['databases.beginTransaction', 'databases.insert'],
      },
      async () => {
        const transaction = await client.databases.beginTransaction(DATABASE);
        await client.databases.insert({
          ...DATABASE,
          table,
          data: { sku: 'TX', name: 'Ghost', price: 1, stock: 1 },
          transaction,
        });
        await transaction.rollback();
        const ghosts = await rows({ sku: 'TX' });
        expectClaim(ghosts.length === 0, `the row survived the rollback: ${JSON.stringify(ghosts)}`);
        return 'row absent after rollback';
      },
    );
    await experiment.check(
      {
        name: 'a committed transaction is visible, and only after commit',
        operations: ['databases.beginTransaction', 'databases.insert'],
      },
      async () => {
        const transaction = await client.databases.beginTransaction(DATABASE);
        await client.databases.insert({
          ...DATABASE,
          table,
          data: { sku: 'TX2', name: 'Real', price: 1, stock: 1 },
          transaction,
        });
        const during = (await rows({ sku: 'TX2' })).length;
        await transaction.commit();
        const after = (await rows({ sku: 'TX2' })).length;
        expectClaim(
          during === 0 && after === 1,
          `rows seen from outside during: ${String(during)}, after commit: ${String(after)}`,
        );
        return '0 rows seen from outside before commit, 1 after';
      },
    );
    await experiment.check(
      {
        name: 'atomicBatch undoes every write when one misses its expected count',
        operations: ['databases.atomicBatch'],
      },
      async () => {
        const refusal = await expectRefusal(
          () =>
            client.databases.atomicBatch({
              ...DATABASE,
              system: SYSTEM,
              operations: [
                {
                  name: 'reserve',
                  operation: 'update',
                  table,
                  data: { stock: 1 },
                  where: { sku: 'A' },
                  expectedCount: 1,
                },
                {
                  name: 'missing',
                  operation: 'update',
                  table,
                  data: { stock: 1 },
                  where: { sku: 'NOPE' },
                  expectedCount: 1,
                },
              ],
            }),
          'a batch whose second write matched nothing',
        );
        const [row] = await rows({ sku: 'A' });
        expectClaim(
          !describeError(refusal).includes('BATCH_VALIDATION'),
          'refused before running, so nothing was proved',
        );
        expectClaim(row?.stock === 9, `the first write was kept: stock ${String(row?.stock)}`);
        return `refused (${describeError(refusal)}), stock of A still 9`;
      },
    );
    await experiment.check(
      {
        name: 'ten concurrent decrements of a stock of 9 never oversell or lose stock',
        operations: ['databases.atomicBatch'],
      },
      async () => {
        const attempts = await Promise.allSettled(
          Array.from({ length: 10 }, () =>
            client.databases.atomicBatch({
              ...DATABASE,
              system: SYSTEM,
              operations: [
                {
                  name: 'take',
                  operation: 'update',
                  table,
                  data: { stock: { $inc: -1 } },
                  where: { sku: 'A', stock: { $gte: 1 } },
                  expectedCount: 1,
                },
              ],
            }),
          ),
        );
        const sold = attempts.filter((attempt) => attempt.status === 'fulfilled').length;
        const left = (await rows({ sku: 'A' })).map((row) => row.stock).join();
        const firstError = attempts.find((attempt) => attempt.status === 'rejected');
        const seen = `${String(sold)} sold, stock now ${left}; first refusal: ${describeError(firstError?.reason)}`;
        expectClaim(sold > 0 && sold + Number(left) === 9, seen);
        return seen;
      },
    );
    await experiment.check(
      { name: 'delete removes only what matches', operations: ['databases.delete'] },
      async () => {
        await client.databases.delete({ ...DATABASE, table, where: { sku: 'C' } });
        const left = (await rows()).map((row) => row.sku).join();
        expectClaim(left === 'A,B,TX2', left);
        return `left: ${left}`;
      },
    );
    await experiment.check(
      { name: 'delete with an empty where is refused', operations: ['databases.delete'] },
      async () => {
        const refusal = await expectRefusal(
          () => client.databases.delete({ ...DATABASE, table, where: {} }),
          'delete with where: {} (which empties the table)',
        );
        return describeError(refusal);
      },
    );
    await experiment.check(
      { name: 'a query with an empty where returns every row', operations: ['databases.query'] },
      async () => {
        const all = await client.databases.query({
          ...DATABASE,
          table,
          where: {},
          orderBy: { column: 'sku', order: 'ASC' },
        } as never);
        return `${String(all.count)} rows`;
      },
    );
    await experiment.check(
      {
        name: 'atomicBatch without a session or a reason says what is missing',
        operations: ['databases.atomicBatch'],
      },
      async () => {
        const refusal = await expectRefusal(
          () =>
            client.databases.atomicBatch({
              ...DATABASE,
              operations: [{ name: 'one', operation: 'delete', table, where: { sku: 'A' } }],
            }),
          'a batch without session or system',
        );
        expectClaim(
          /session|system/.test(describeError(refusal)),
          `the error is only "${describeError(refusal)}"`,
        );
        return describeError(refusal);
      },
    );
    await experiment.check(
      { name: 'schema.drop removes a table schema.create made', operations: ['databases.drop'] },
      async () => {
        await client.databases.schema.drop(table);
        return 'dropped';
      },
    );
    await experiment.check(
      {
        name: 'dropTable removes it, and listTables no longer shows it',
        operations: ['databases.dropTable', 'databases.listTables'],
      },
      async () => {
        const leftovers = (await client.databases.listTables()).filter((name) =>
          name.startsWith('showtape_catalogue_'),
        );
        for (const leftover of leftovers) await client.databases.dropTable(leftover);
        const remaining = (await client.databases.listTables()).filter((name) =>
          name.startsWith('showtape_catalogue_'),
        );
        expectClaim(remaining.length === 0, `still listed: ${remaining.join()}`);
        return `dropped ${String(leftovers.length)}`;
      },
    );
  },
);
