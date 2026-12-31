import { target } from '@showtape/experiment-support';
import { ensureGraph, GRAPH } from '@showtape/p4-data-ai/graph';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const PURCHASES = [
  { buyer: 'Ada', tapes: ['Signal 60', 'Tide 90', 'Ferric 46'] },
  { buyer: 'Ben', tapes: ['Signal 60', 'Tide 90'] },
  { buyer: 'Chidi', tapes: ['Tide 90', 'Night Metal 90'] },
  { buyer: 'Dayo', tapes: ['Signal 60', 'Tide 90', 'Night Metal 90'] },
  { buyer: 'Efe', tapes: ['Ferric 46', 'Night Metal 90'] },
];
// Cypher, not createNode: calls by node id also change an unrelated node (ductape-emails#56).
const SAVE = `UNWIND $purchases AS purchase
  MERGE (buyer:ShowTapeDemoBuyer {name: purchase.buyer})
  WITH buyer, purchase UNWIND purchase.tapes AS tape
  MERGE (product:ShowTapeDemoTape {name: tape})
  MERGE (buyer)-[:BOUGHT]->(product)`;
const ALSO_BOUGHT = `MATCH (:ShowTapeDemoTape {name: $tape})<-[:BOUGHT]-(buyer)-[:BOUGHT]->(other)
  RETURN other.name AS name, toString(count(buyer)) AS buyers ORDER BY count(buyer) DESC, name`;

/** Follows who bought what, to suggest the next tape. */
export function alsoBoughtDemo({ client }: Stage): Demo {
  const run = async (tell: Tell, input: string): Promise<string> => {
    const tape = PURCHASES.some(({ tapes }) => tapes.includes(input)) ? input : 'Signal 60';
    tell(`A customer is looking at ${tape}. Who else bought it, and what else did they take?`);
    const { records } = await client.graph.query(ALSO_BOUGHT, { tape });
    const found = records as unknown as { name: string; buyers: string }[];
    for (const { name, buyers } of found) tell(`${name}: ${buyers} of them bought it too.`);
    const [best] = found;
    promise(best !== undefined, 'no suggestions');
    return `Suggest ${best?.name ?? ''}. The answer comes from how people and tapes are connected.`;
  };
  const prepare = async (): Promise<void> => {
    await ensureGraph(client);
    await client.graph.connect({ ...target, graph: GRAPH });
    await client.graph.query(SAVE, { purchases: PURCHASES });
  };
  return { id: 'also-bought', needs: ['NEO4J_URI', 'NEO4J_USERNAME', 'NEO4J_PASSWORD'], prepare, run };
}
