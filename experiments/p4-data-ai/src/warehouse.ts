import { CheckBlocked, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, target, unique } from '@showtape/experiment-support';
import { ensureGraph, GRAPH } from './setup/graph.js';

const DATABASE = { ...target, database: 'showtape_postgres' } as const;

await runExperiment('P4-warehouse', 'Warehouse: one query across Postgres and Neo4j', async (experiment) => {
  const client = openClient();
  const table = unique('showtape_stock');
  const label = unique('ShowTapeProduct');
  const stock = { type: 'database', tag: 'showtape_postgres', entity: table, alias: 's' } as const;
  const products = { type: 'graph', tag: GRAPH, entity: label, alias: 'p' } as const;
  await client.databases.connect(DATABASE);
  await client.databases.createTable({
    name: table,
    columns: [
      { name: 'sku', type: 'varchar', length: 20, primaryKey: true, nullable: false },
      { name: 'quantity', type: 'integer', nullable: false },
    ],
  });
  const data = [
    { sku: 'A', quantity: 5 },
    { sku: 'B', quantity: 0 },
    { sku: 'C', quantity: 9 },
  ];
  await client.databases.insert({ ...DATABASE, table, data });
  await ensureGraph(client);
  await client.graph.connect({ ...target, graph: GRAPH });
  for (const [sku, name] of [
    ['A', 'Tape'],
    ['B', 'Reel'],
  ])
    await client.graph.createNode({ labels: [label], properties: { sku, name } });

  const readable = await experiment.check(
    { name: 'select reads one source with a filter and an order', operations: ['warehouse.select'] },
    async () => {
      const found = await client.warehouse.select<{ sku: string }>({
        ...target,
        source: stock,
        where: { quantity: { $gt: 0 } },
        orderBy: [{ field: 'quantity', order: 'DESC' }],
      });
      const seen = JSON.stringify(found);
      expectClaim(found.map((row) => row.sku).join() === 'C,A', seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'one query joins Postgres stock with Neo4j products', operations: ['warehouse.query'] },
    async () => {
      const result = await client.warehouse.query({
        ...target,
        query: {
          operation: 'select',
          from: stock,
          join: [{ type: 'inner', source: products, on: { left: 's.sku', right: 'p.sku' } }],
        },
      });
      const seen = JSON.stringify(result.data).slice(0, 300);
      const complete = result.data.length === 2 && seen.includes('Tape') && seen.includes('"quantity":5');
      expectClaim(complete, `${String(result.data.length)} rows: ${seen}`);
      return seen;
    },
  );
  await experiment.check(
    {
      name: 'a transaction across both stores undoes the first write when the second fails',
      operations: ['warehouse.transaction'],
      limit: 60_000,
    },
    async () => {
      if (!readable) throw new CheckBlocked('no source can be used, so any transaction fails');
      const outcome = await client.warehouse
        .transaction({
          ...target,
          operations: [
            { operation: 'insert', from: stock, data: { sku: 'D', quantity: 1 } },
            { operation: 'insert', from: { ...stock, entity: `${table}_missing` }, data: { sku: 'D' } },
          ],
        })
        .then(
          (result) => `status ${result.status}`,
          (error: unknown) => (error instanceof Error ? error.message : String(error)),
        );
      const left = await client.databases.count({ ...DATABASE, table, where: { sku: 'D' } });
      expectClaim(left === 0, `the first row is still there; ${outcome.slice(0, 200)}`);
      return `row undone; ${outcome.slice(0, 200)}`;
    },
  );
  await client.graph.query(`MATCH (n:${label}) DETACH DELETE n`);
  await client.graph.closeAll();
  await client.databases.dropTable(table);
});
