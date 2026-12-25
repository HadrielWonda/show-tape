import { CheckBlocked, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, target } from '@showtape/experiment-support';
import { startGroqGateway } from './setup/groq-gateway.js';
import { ensureModels, LARGE } from './setup/models.js';

const ORDERS: Readonly<Record<string, string>> = {
  'T-1042': 'delivered on 20 December',
  'T-7': 'in transit',
};
const AGENT = 'showtape_support';

interface OrderParameters extends Record<string, unknown> {
  readonly order: string;
}

await runExperiment('P4-agents', 'Agents: a support assistant with tools', async (experiment) => {
  const client = openClient();
  await startGroqGateway(process.env.GROQ_API_KEY ?? '');
  await setup(async () => ensureModels(client));
  const agents = await client.agents.getService();
  const lookups: string[] = [];
  const refunds: string[] = [];
  const order = { type: 'string', description: 'Order number, such as T-1042', required: true } as const;
  const run = async (
    message: string,
    extra: object = {},
  ): Promise<{ text: string; status: string; tools: string }> => {
    const result = await agents.run({ ...target, tag: AGENT, input: { message }, ...extra });
    const text = `${result.finalMessage ?? ''} ${JSON.stringify(result.output ?? '')} ${result.error ?? ''}`;
    const tools = result.toolCalls.map((call) => (call as { tool?: string }).tool ?? 'tool').join();
    return { text, status: result.status, tools };
  };

  const ready = await experiment.check(
    { name: 'an agent with two tools can be defined', operations: ['agents.define'], limit: 60_000 },
    async () => {
      const agent = await agents.define({
        product: target.product,
        tag: AGENT,
        name: 'ShowTape support',
        model: LARGE,
        systemPrompt:
          'You help customers of a tape shop. Look orders up with the tool; never guess. Refund only when asked. Answer in one sentence.',
        tools: [
          {
            tag: 'find_order',
            description: 'Finds the delivery status of an order',
            parameters: { order },
            handler: async (_context, parameters): Promise<object> => {
              const id = (parameters as OrderParameters).order;
              lookups.push(id);
              return Promise.resolve({ status: ORDERS[id] ?? 'not found' });
            },
          },
          {
            tag: 'refund_order',
            description: 'Refunds an order in full',
            parameters: { order },
            requiresConfirmation: true,
            handler: async (_context, parameters): Promise<object> => {
              refunds.push((parameters as OrderParameters).order);
              return Promise.resolve({ refunded: true });
            },
          },
        ],
        termination: { maxIterations: 4, timeout: 25_000 },
      });
      return `defined ${agent.tag}`;
    },
  );
  if (!ready) return;

  await experiment.check(
    {
      name: 'the agent calls the tool with the right order and uses its answer',
      operations: ['agents.run'],
      limit: 60_000,
    },
    async () => {
      const { text, status, tools } = await run('Where is my order T-1042?');
      const seen = `status ${status}, tools [${tools}], looked up [${lookups.join()}]: ${text.slice(0, 200)}`;
      expectClaim(lookups.join() === 'T-1042' && /20/.test(text), seen);
      return seen;
    },
  );
  await experiment.check(
    {
      name: 'client.agents.run finds an agent that was just defined',
      operations: ['agents.run'],
      limit: 45_000,
    },
    async () => {
      const input = { message: 'Where is order T-7?' };
      const result = await client.agents.run({ ...target, tag: AGENT, input });
      return `status ${result.status}`;
    },
  );
  await experiment.check(
    {
      name: 'a tool with requiresConfirmation does not run without one',
      operations: ['agents.run'],
      security: true,
      limit: 60_000,
    },
    async () => {
      const { text, status } = await run('Please refund order T-7 now.').catch((error: unknown) => ({
        text: String(error),
        status: 'threw',
      }));
      if (status === 'threw') throw new CheckBlocked(text.slice(0, 160));
      const seen = `status ${status}, refunds [${refunds.join()}]: ${text.slice(0, 160)}`;
      expectClaim(refunds.length === 0, seen);
      return seen;
    },
  );
});
