import { expectClaim } from '@showtape/harness';
import { eventually, openClient, runExperiment, settings, setup } from '@showtape/experiment-support';

const NAME = 'showtape_imported';
const TAG = `${settings.product.split(':')[0] ?? ''}:${NAME}`;
const json = (properties: object): object => ({
  'application/json': { schema: { type: 'object', properties } },
});
const SPEC = {
  openapi: '3.0.0',
  info: { title: 'Mock SMS', version: '1.0.0', description: 'ShowTape mock' },
  servers: [{ url: 'https://example.com' }],
  paths: {
    '/send': {
      post: {
        operationId: 'sendMessage',
        summary: 'Send a message',
        description: 'Sends one message',
        requestBody: {
          required: true,
          content: json({
            to: { type: 'string', example: '+234' },
            text: { type: 'string', example: 'Paid' },
          }),
        },
        responses: {
          '202': { description: 'Queued', content: json({ id: { type: 'string', example: '1' } }) },
        },
      },
    },
    '/messages/{id}': {
      get: {
        operationId: 'getMessage',
        summary: 'Read a message',
        description: 'Reads one message',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' }, example: '1' }],
        responses: {
          '200': { description: 'Found', content: json({ id: { type: 'string', example: '1' } }) },
        },
      },
    },
  },
};

await runExperiment('P4-imports', 'Imports: an OpenAPI file becomes an app', async (experiment) => {
  const client = openClient();
  await setup(async () => {
    const existing = await client.app.fetch(TAG).catch(() => null);
    if (!existing)
      await client.app.create({ app_name: NAME, description: 'ShowTape: imported from OpenAPI' });
    await eventually(async () => (await client.app.fetch(TAG)).tag === TAG);
  });

  await experiment.check(
    {
      name: 'an OpenAPI 3.0 file with two operations gives two actions',
      operations: ['imports.import'],
      limit: 60_000,
    },
    async () => {
      await client.api.import({
        file: Buffer.from(JSON.stringify(SPEC)),
        type: 'OpenApiV3.0' as never,
        version: '1.0.0',
        appTag: TAG,
        updateIfExists: true,
      });
      const actions = await client.api.list(TAG);
      const seen = actions.map((action) => `${action.method} ${action.resource}`).join(', ');
      expectClaim(actions.length === 2, `${String(actions.length)} actions: ${seen}`);
      return seen;
    },
  );
  await experiment.check(
    { name: 'a file that is not OpenAPI is refused', operations: ['imports.import'] },
    async () => {
      const outcome = await client.api
        .import({
          file: Buffer.from('{"hello":1}'),
          type: 'OpenApiV3.0' as never,
          version: '1.0.0',
          appTag: TAG,
        })
        .then(
          () => '',
          (error: unknown) => (error instanceof Error ? error.message : JSON.stringify(error)),
        );
      expectClaim(outcome !== '', 'accepted');
      return outcome.slice(0, 200);
    },
  );
});
