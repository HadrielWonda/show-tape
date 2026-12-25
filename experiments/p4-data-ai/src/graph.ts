import { CheckBlocked, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, target, unique } from '@showtape/experiment-support';
import { ensureGraph, GRAPH } from './setup/graph.js';

const ALSO_BOUGHT = `MATCH (:%L {name: $name})<-[:BOUGHT]-(buyer)-[:BOUGHT]->(other)
  RETURN other.name AS name, count(buyer) AS buyers ORDER BY buyers DESC, name`;

await runExperiment('P4-graph', 'Graph: customers also bought, on Neo4j', async (experiment) => {
  const client = openClient();
  const label = unique('ShowTape');
  const ids = new Map<string, string | number>();
  const node = async (name: string): Promise<void> => {
    const { node: created } = await client.graph.createNode({ labels: [label], properties: { name } });
    ids.set(name, created.id);
  };
  const buy = async (buyer: string, product: string): Promise<unknown> =>
    client.graph.createRelationship({
      type: 'BOUGHT',
      startNodeId: ids.get(buyer),
      endNodeId: ids.get(product),
      properties: { at: '2026-12-25' },
    });
  const countAll = async (): Promise<number> => (await client.graph.countNodes([label])).count;

  const ready = await experiment.check(
    {
      name: 'Neo4j can be registered and connected',
      operations: ['graphs.create', 'graphs.connect'],
      limit: 60_000,
    },
    async () => {
      await ensureGraph(client);
      const answer = await client.graph.connect({ ...target, graph: GRAPH });
      expectClaim(answer.connected, JSON.stringify(answer));
      return `connected, version ${String(answer.version)}`;
    },
  );
  if (!ready) return;

  await experiment.check(
    {
      name: 'nodes and relationships are created and counted',
      operations: ['graphs.createNode', 'graphs.createRelationship', 'graphs.countNodes'],
      limit: 60_000,
    },
    async () => {
      for (const name of ['ada', 'ben', 'tape', 'reel', 'deck']) await node(name);
      await buy('ada', 'tape');
      await buy('ada', 'reel');
      await buy('ben', 'tape');
      await buy('ben', 'reel');
      await buy('ben', 'deck');
      const total = await countAll();
      const { count: bought } = await client.graph.countRelationships(['BOUGHT']);
      expectClaim(
        total === 5 && bought === 5,
        `${String(total)} nodes and ${String(bought)} purchases for 5 calls each`,
      );
      return '5 nodes, 5 purchases';
    },
  );
  await experiment.check(
    { name: 'a Cypher query answers "customers also bought"', operations: ['graphs.query'] },
    async () => {
      const result = await client.graph.query(ALSO_BOUGHT.replace('%L', label), { name: 'tape' });
      const seen = JSON.stringify(result.records);
      const names = [...seen.matchAll(/"(reel|deck)"/g)].map((match) => match[1]);
      expectClaim(names.join() === 'reel,deck', seen.slice(0, 300));
      return 'reel (2 buyers), then deck (1)';
    },
  );
  await experiment.check(
    { name: 'findNodes filters by property', operations: ['graphs.findNodes'] },
    async () => {
      const { nodes } = await client.graph.findNodes({ labels: [label], where: { name: 'deck' } });
      expectClaim(nodes.length === 1, `${String(nodes.length)} found`);
      return '1 found';
    },
  );
  await experiment.check(
    { name: 'shortestPath links two products through a buyer', operations: ['graphs.shortestPath'] },
    async () => {
      const found = await client.graph.shortestPath({
        startNodeId: ids.get('tape'),
        endNodeId: ids.get('deck'),
        relationshipTypes: ['BOUGHT'],
        directed: false,
        maxDepth: 4,
      });
      const names = found.path?.nodes.map((step) => (step.properties as { name: string }).name).join(' - ');
      expectClaim(names === 'tape - ben - deck', JSON.stringify(found).slice(0, 300));
      return names;
    },
  );
  await experiment.check(
    {
      name: 'a transaction that throws leaves nothing behind',
      operations: ['graphs.executeTransaction', 'graphs.createNode'],
    },
    async () => {
      const before = await countAll();
      await client.graph
        .executeTransaction(async (transaction) => {
          await client.graph.createNode({ labels: [label], properties: { name: 'ghost' } }, transaction);
          throw new Error('stop');
        })
        .catch(() => undefined);
      const after = await countAll();
      expectClaim(after === before, `${String(before)} nodes before, ${String(after)} after`);
      return 'node absent after rollback';
    },
  );
  await experiment.check(
    { name: 'text in a property cannot change the query', operations: ['graphs.findNodes'], security: true },
    async () => {
      const { nodes } = await client.graph.findNodes({ labels: [label], where: { name: "x' OR 1=1 //" } });
      expectClaim(nodes.length === 0, `${String(nodes.length)} nodes matched`);
      return 'matched nothing';
    },
  );
  await experiment.check(
    {
      name: 'changing one node by id leaves the node with internal id 4 alone',
      operations: ['graphs.updateNode'],
    },
    async () => {
      // Neo4j 5 ids look like 4:<uuid>:17, and the SDK also matches parseInt(id), which is 4.
      const fourth = async (): Promise<string> =>
        JSON.stringify((await client.graph.query('MATCH (n) WHERE id(n) = 4 RETURN n.name AS name')).records);
      const before = await fourth();
      if (before === '[]') throw new CheckBlocked('no node has internal id 4 at the moment');
      const target4 = [...ids].find(([name]) => !before.includes(name));
      await client.graph.updateNode({ id: target4?.[1], properties: { note: 'changed' } });
      const hit = await client.graph.query(
        'MATCH (n) WHERE id(n) = 4 AND n.note = "changed" RETURN n.name AS name',
      );
      expectClaim(hit.records.length === 0, `changing ${String(target4?.[0])} also changed ${before}`);
      return `${before} untouched`;
    },
  );
  await experiment.check(
    { name: 'the test nodes can be deleted with their relationships', operations: ['graphs.query'] },
    async () => {
      await client.graph.query(`MATCH (n:${label}) DETACH DELETE n`);
      expectClaim((await countAll()) === 0, `${String(await countAll())} left`);
      return '0 left';
    },
  );
  await client.graph.closeAll();
});
