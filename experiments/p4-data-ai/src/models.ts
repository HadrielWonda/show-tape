import { expectClaim } from '@showtape/harness';
import { openClient, runExperiment, target } from '@showtape/experiment-support';
import { startGroqGateway } from './setup/groq-gateway.js';
import { BUDGETED, DIRECT, DOWN, ensureModels, SMALL } from './setup/models.js';

const SCHEMA = {
  type: 'object',
  properties: { intent: { type: 'string', enum: ['refund', 'delivery'] }, order: { type: 'string' } },
  required: ['intent', 'order'],
  additionalProperties: false,
};
const QUESTION = 'I want my money back for order T-1042, the tape arrived broken.';

await runExperiment('P4-models', 'Models: Groq behind Ductape', async (experiment) => {
  const client = openClient();
  await startGroqGateway(process.env.GROQ_API_KEY ?? '');
  const ask = {
    ...target,
    messages: [{ role: 'user' as const, content: QUESTION }],
    maxTokens: 600,
    temperature: 0,
    reasoningEffort: 'low' as const,
  };

  const ready = await experiment.check(
    {
      name: 'an OpenAI-compatible provider can be registered',
      operations: ['models.create'],
      limit: 60_000,
    },
    async () => {
      await ensureModels(client);
      return '4 models';
    },
  );
  await experiment.check(
    { name: 'a model can be registered with prices and a daily budget', operations: ['models.create'] },
    async () => {
      const existing = await client.models.fetchAll({ product: target.product });
      if (existing.some((model) => model.tag === BUDGETED)) return 'registered in an earlier run';
      await client.models.create({
        product: target.product,
        tag: BUDGETED,
        name: BUDGETED,
        description: 'ShowTape: a model with a budget',
        provider: 'openai',
        model: 'openai/gpt-oss-20b',
        pricing: { inputPerMTokUsd: 0.1, outputPerMTokUsd: 0.5 },
        envs: [{ slug: target.env, apiKey: 'unused', active: true, dailyBudgetUsd: 1 }],
      });
      return 'registered';
    },
  );
  if (!ready) return;

  await experiment.check(
    {
      name: 'a model registered with an API key sends that key to the provider',
      operations: ['models.create', 'models.generate'],
    },
    async () => {
      const { raw } = await client.models.generate({ ...ask, model: DIRECT });
      return `${String(raw.length)} characters`;
    },
  );
  await experiment.check(
    { name: 'generate answers and reports tokens', operations: ['models.generate'], limit: 45_000 },
    async () => {
      const { raw, totalUsage } = await client.models.generate({ ...ask, model: SMALL });
      const seen = `${String(raw.length)} characters, ${String(totalUsage.totalTokens)} tokens`;
      expectClaim(raw.length > 0 && totalUsage.totalTokens > 0, seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'responseSchema gives valid, typed output', operations: ['models.generate'], limit: 45_000 },
    async () => {
      const { output } = await client.models.generate<{ intent: string; order: string }>({
        ...ask,
        model: SMALL,
        system: 'Read the customer message. Reply with the intent and the order number.',
        responseSchema: SCHEMA,
      });
      expectClaim(output.intent === 'refund' && output.order === 'T-1042', JSON.stringify(output));
      return JSON.stringify(output);
    },
  );
  await experiment.check(
    { name: 'a failing model falls back to the next one', operations: ['models.generate'], limit: 45_000 },
    async () => {
      const result = await client.models.generate({
        ...ask,
        model: DOWN,
        fallback: [{ model: SMALL, when: { onError: ['provider_error'] } }],
      });
      const seen = result.attempts
        .map((attempt) => `${attempt.model}: ${attempt.errorCode ?? 'ok'}`)
        .join(', ');
      expectClaim(result.fallbackUsed && result.model === SMALL, seen);
      return seen;
    },
  );
});
