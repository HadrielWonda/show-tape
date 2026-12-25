import type { Client } from '@showtape/platform';
import { eventually, target } from '@showtape/experiment-support';

export const GRAPH = 'showtape_neo4j';

/** Registers Neo4j AuraDB as a Ductape graph; leaves an existing one alone. */
export async function ensureGraph(client: Client): Promise<void> {
  const existing = await client.graph.fetch(target.product, GRAPH).catch(() => null);
  if (existing) return;
  const { NEO4J_URI = '', NEO4J_USERNAME, NEO4J_PASSWORD, NEO4J_DATABASE } = process.env;
  await client.graph.create({
    product: target.product,
    name: 'ShowTape Neo4j',
    tag: GRAPH,
    type: 'neo4j',
    description: 'ShowTape: who bought what',
    envs: [
      {
        slug: target.env,
        connection_url: NEO4J_URI,
        username: NEO4J_USERNAME,
        password: NEO4J_PASSWORD,
        database: NEO4J_DATABASE,
      },
    ],
  } as never);
  await eventually(async () => (await client.graph.fetch(target.product, GRAPH)).tag === GRAPH);
}
