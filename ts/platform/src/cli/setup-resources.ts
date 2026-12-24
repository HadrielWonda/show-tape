// Not exported from the package root, though the SDK docs use it (finding 11 in docs/PLAN.md).
import { DatabaseType } from '@ductape/sdk/dist/database/types/enums.js';
import { loadLocalEnvironment } from '../configuration/local-environment.js';
import { readRequiredVariables } from '../configuration/required-variables.js';
import { createDuctapeClient, type Client } from '../ductape/ductape-client.js';
import { readDuctapeSettings } from '../ductape/ductape-settings.js';
import { databaseUrlFor, redisBrokerConnection } from '../resources/connection-urls.js';

/**
 * Registers Neon (Postgres) and Upstash (Redis broker) as Ductape resources in dev, stg and prd,
 * then checks each connection.
 *
 * Each environment gets its own database on Neon's default branch (`showtape_dev`, ...), because
 * new Neon branches in this project expire after 7 days. Connection URLs are built from
 * DATABASE_URL and REDIS_URL and are never printed.
 *
 * Idempotent: a resource that already exists is left alone. Usage: `npm run setup:resources`
 */
const ENVIRONMENTS = ['dev', 'stg', 'prd'] as const;
const DATABASE_TAG = 'showtape_postgres';
const BROKER_TAG = 'showtape_redis';

loadLocalEnvironment();
const settings = readDuctapeSettings();
const urls = readRequiredVariables(['DATABASE_URL', 'REDIS_URL'], 'Neon and Upstash');
const ductape = createDuctapeClient(settings, { runtimeSync: false });

await step('database', () => ensureDatabase(ductape));
await step('broker', () => ensureBroker(ductape));
for (const env of ENVIRONMENTS) {
  await step(`database test (${env})`, () => testDatabase(ductape, env));
  await step(`broker test (${env})`, () => testBroker(ductape, env));
}
await ductape.close();

async function ensureDatabase(client: Client): Promise<string> {
  const existing: unknown = await client.databases.fetch(settings.product, DATABASE_TAG).catch(() => null);
  if (existing !== null && existing !== undefined) return 'already registered';
  await client.databases.create({
    product: settings.product,
    name: 'ShowTape Postgres',
    tag: DATABASE_TAG,
    type: DatabaseType.POSTGRESQL,
    // `description` is typed as optional but the server refuses it (finding 12 in docs/PLAN.md).
    envs: ENVIRONMENTS.map((slug) => ({
      slug,
      connection_url: databaseUrlFor(urls.DATABASE_URL, `showtape_${slug}`),
    })),
  });
  return 'registered';
}

async function ensureBroker(client: Client): Promise<string> {
  const existing: unknown = await client.events.fetch(settings.product, BROKER_TAG).catch(() => null);
  if (existing !== null && existing !== undefined) return 'already registered';
  // The server requires `channel`, which RedisConfig does not declare (finding 12 in docs/PLAN.md).
  const config = (): object => ({ ...redisBrokerConnection(urls.REDIS_URL), channel: 'showtape' });
  // Topics are added one by one later: the server refuses `topics` here, even empty (finding 12).
  await client.events.create({
    product: settings.product,
    name: 'ShowTape Redis',
    tag: BROKER_TAG,
    description: 'Upstash Redis (TLS only) as the event broker.',
    // A fresh config per environment: the SDK swaps the password for a secret reference in place,
    // so a shared object would point stg and prd at the dev secret (finding 13 in docs/PLAN.md).
    envs: ENVIRONMENTS.map((slug) => ({ slug, type: 'redis', config: config() }) as never),
  });
  return 'registered';
}

/**
 * `testConnection` cannot succeed after `connect` (its context holds the unresolved secret
 * reference: finding 13), so the real check is a call that reaches Postgres.
 */
async function testDatabase(client: Client, env: string): Promise<string> {
  const target = { product: settings.product, database: DATABASE_TAG, env };
  await client.databases.connect(target);
  const probe = JSON.stringify(await client.databases.testConnection(target));
  const tables = await client.databases.listTables();
  await client.databases.disconnect();
  return `reached Postgres (${String(tables.length)} tables); testConnection said ${probe}`;
}

async function testBroker(client: Client, env: string): Promise<string> {
  const result = await client.events.testConnection({ product: settings.product, env, broker: BROKER_TAG });
  return JSON.stringify(result);
}

/** Runs one step and prints its result; errors are reduced to status and message (no URLs). */
async function step(label: string, action: () => Promise<string>): Promise<void> {
  const result = await action().catch((error: unknown) => `FAILED: ${safeMessage(error)}`);
  console.log(`${label}: ${result}`);
}

function safeMessage(error: unknown): string {
  const failure = error as { response?: { status?: number; data?: unknown }; message?: string };
  const status = failure.response?.status === undefined ? '' : `HTTP ${String(failure.response.status)} `;
  const body = JSON.stringify(failure.response?.data ?? failure.message ?? 'unknown error');
  return `${status}${redact(body).slice(0, 300)}`;
}

/** Removes anything that looks like a connection URL or a password before printing. */
function redact(text: string): string {
  return text.replace(/(postgres(?:ql)?|rediss?):\/\/[^\s"']+/g, '$1://[redacted]');
}
