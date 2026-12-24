import { describeError, expectClaim, expectRefusal } from '@showtape/harness';
import { openClient, runExperiment, target, unique } from '@showtape/experiment-support';

await runExperiment('E12', 'Secrets are scoped per environment', async (experiment) => {
  const client = openClient();
  const key = unique('SHOWTAPE_E12').toUpperCase();
  const reference = `$Secret{${key}}`;
  const value = 'not-a-real-secret';

  await experiment.check(
    {
      name: 'a secret can be created, listed and found',
      operations: ['secrets.create', 'secrets.exists', 'secrets.list'],
    },
    async () => {
      await client.secrets.create({
        key,
        value,
        description: 'ShowTape E12, deleted by the same run',
        envs: ['stg'],
      });
      const exists = await client.secrets.exists(key);
      const metadata = (await client.secrets.list()).find((secret) => secret.key === key);
      expectClaim(
        exists && metadata !== undefined,
        `exists ${String(exists)}, listed ${String(metadata !== undefined)}`,
      );
      expectClaim(!JSON.stringify(metadata).includes(value), 'list returned the plain value');
      return `listed with envs ${JSON.stringify(metadata.envs)} and without its value`;
    },
  );
  await experiment.check(
    { name: 'a stg-only secret resolves in stg', operations: ['secrets.resolve'] },
    async () => {
      const result = await client.secrets.resolve({ password: reference }, { env: 'stg' });
      expectClaim(
        result.value.password === value,
        `resolved ${JSON.stringify(result.resolvedKeys)}, failed ${JSON.stringify(result.failedKeys)}`,
      );
      return 'resolved to its value';
    },
  );
  await experiment.check(
    {
      name: 'E12: a stg-only secret does not resolve in dev',
      security: true,
      operations: ['secrets.resolve'],
    },
    async () => {
      const result = await client.secrets
        .resolve({ password: reference }, { env: target.env })
        .catch((error: unknown) => describeError(error));
      const leaked = typeof result !== 'string' && result.value.password === value;
      expectClaim(!leaked, 'the stg secret resolved in dev');
      return typeof result === 'string'
        ? `refused: ${result}`
        : `not resolved, failedKeys ${JSON.stringify(result.failedKeys)}`;
    },
  );
  await experiment.check(
    {
      name: 'E12: resolving without naming an environment does not bypass the scope',
      security: true,
      operations: ['secrets.resolve'],
    },
    async () => {
      const result = await client.secrets
        .resolve({ password: reference })
        .catch((error: unknown) => describeError(error));
      const leaked = typeof result !== 'string' && result.value.password === value;
      expectClaim(!leaked, 'a dev client resolved the stg secret by leaving env out');
      return typeof result === 'string'
        ? `refused: ${result}`
        : `not resolved, failedKeys ${JSON.stringify(result.failedKeys)}`;
    },
  );
  await experiment.check(
    {
      name: 'E12: secrets.fetch from a dev client does not hand over a stg secret',
      security: true,
      operations: ['secrets.fetch'],
    },
    async () => {
      const secret = await client.secrets.fetch(key).catch((error: unknown) => describeError(error));
      expectClaim(
        typeof secret === 'string' || !JSON.stringify(secret).includes(value),
        'a client opened for dev fetched the plain stg value',
      );
      return typeof secret === 'string'
        ? `refused: ${secret}`
        : `returned fields ${Object.keys(secret).join(', ')} without the value`;
    },
  );
  await experiment.check(
    {
      name: 'an expired secret does not resolve',
      security: true,
      operations: ['secrets.create', 'secrets.resolve'],
    },
    async () => {
      const expired = `${key}_EXPIRED`;
      await client.secrets.create({ key: expired, value, expires_at: Math.floor(Date.now() / 1000) - 3600 });
      const result = await client.secrets
        .resolve(`$Secret{${expired}}`)
        .catch((error: unknown) => describeError(error));
      await client.secrets.delete(expired);
      expectClaim(
        typeof result === 'string' || result.value !== value,
        'a secret that expired an hour ago resolved',
      );
      return typeof result === 'string' ? `refused: ${result}` : 'not resolved';
    },
  );
  await experiment.check(
    {
      name: 'a secret scoped to one app does not resolve for another',
      security: true,
      operations: ['secrets.create', 'secrets.resolve'],
    },
    async () => {
      const scoped = `${key}_SCOPED`;
      await client.secrets.create({ key: scoped, value, scope: ['some_app'] });
      const result = await client.secrets
        .resolve(`$Secret{${scoped}}`, { app: 'other_app' })
        .catch((error: unknown) => describeError(error));
      await client.secrets.delete(scoped);
      expectClaim(typeof result === 'string' || result.value !== value, 'it resolved for other_app');
      return typeof result === 'string' ? `refused: ${result}` : 'not resolved';
    },
  );
  await experiment.check(
    {
      name: 'an update changes what the reference resolves to',
      operations: ['secrets.update', 'secrets.resolve'],
    },
    async () => {
      await client.secrets.update(key, { value: 'changed' });
      const result = await client.secrets.resolve(reference, { env: 'stg' });
      expectClaim(
        result.value === 'changed',
        `resolved to ${result.value === value ? 'the old value' : 'something else'}`,
      );
      return 'resolved to the new value at once';
    },
  );
  await experiment.check(
    { name: 'validate reports a missing key', operations: ['secrets.validate'] },
    async () => {
      const result = await client.secrets.validate({ first: reference, second: '$Secret{SHOWTAPE_MISSING}' });
      expectClaim(
        !result.valid && result.missingKeys.includes('SHOWTAPE_MISSING') && result.existingKeys.includes(key),
        JSON.stringify(result),
      );
      return JSON.stringify(result);
    },
  );
  await experiment.check(
    {
      name: 'a revoked secret no longer resolves',
      security: true,
      operations: ['secrets.revoke', 'secrets.resolve'],
    },
    async () => {
      await client.secrets.revoke(key);
      const result = await client.secrets
        .resolve(reference, { env: 'stg' })
        .catch((error: unknown) => describeError(error));
      expectClaim(
        typeof result === 'string' || result.value !== 'changed',
        'the revoked secret still resolved',
      );
      return typeof result === 'string'
        ? `refused: ${result}`
        : `not resolved, failedKeys ${JSON.stringify(result.failedKeys)}`;
    },
  );
  await experiment.check(
    { name: 'delete removes it', operations: ['secrets.delete', 'secrets.exists'] },
    async () => {
      await client.secrets.delete(key);
      expectClaim(!(await client.secrets.exists(key)), 'still exists after delete');
      return 'gone';
    },
  );
  await experiment.check(
    {
      name: 'E12: a publishable key cannot create a resource',
      security: true,
      operations: ['secrets.create'],
    },
    async () => {
      const { createDuctapeClient } = await import('@showtape/platform');
      const { settings } = await import('@showtape/experiment-support');
      const publishable = createDuctapeClient(
        { ...settings, accessKey: settings.publishableKey },
        { runtimeSync: false },
      );
      const refusal = await expectRefusal(
        () => publishable.secrets.create({ key: `${key}_PUB`, value }),
        'secrets.create with the publishable key',
      );
      return describeError(refusal);
    },
  );
});
