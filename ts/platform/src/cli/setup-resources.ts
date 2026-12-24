// Not exported from the package root, though the SDK docs use it (ductape-emails#39).
import { DatabaseType } from '@ductape/sdk/dist/database/types/enums.js';
import { loadLocalEnvironment } from '../configuration/local-environment.js';
import { readRequiredVariables } from '../configuration/required-variables.js';
import { createDuctapeClient, type Client } from '../ductape/ductape-client.js';
import { readDuctapeSettings } from '../ductape/ductape-settings.js';
import { databaseUrlFor, redisBrokerConnection } from '../resources/connection-urls.js';

/**
 * Registers Neon (Postgres), Upstash (Redis broker) and, when CLOUDAMQP_URL is set, CloudAMQP
 * (RabbitMQ broker) as Ductape resources in dev, stg and prd,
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
/** CloudAMQP (RabbitMQ over amqps), because the Redis broker cannot do TLS (Ductape-LLC/ductape-emails#34). */
const RABBITMQ_TAG = 'showtape_rabbitmq';
/** Topic names are unique across the whole product, not per broker (ductape-emails#41). */
const PROBE_TOPIC = 'showtape_probe';
const ROUND_TRIP_TIMEOUT_MS = 30_000;

loadLocalEnvironment();
const settings = readDuctapeSettings();
const urls = readRequiredVariables(['DATABASE_URL', 'REDIS_URL'], 'Neon and Upstash');
const ductape = createDuctapeClient(settings, { runtimeSync: false });

await step('database', () => ensureDatabase(ductape));
await step('broker', () => ensureBroker(ductape));
const rabbitUrl = process.env.CLOUDAMQP_URL?.trim() ?? '';
if (rabbitUrl !== '') await step('rabbitmq broker', () => ensureRabbitBroker(ductape, rabbitUrl));
if (rabbitUrl !== '') await step('rabbitmq probe topic', () => ensureProbeTopic(ductape));
for (const env of ENVIRONMENTS) {
  await step(`database test (${env})`, () => testDatabase(ductape, env));
}
// dev only: the three environments share one CloudAMQP vhost, and queues are not scoped by
// environment, so a consumer from one environment takes another's messages (ductape-emails#42).
if (rabbitUrl !== '') await step('rabbitmq round trip (dev)', () => roundTrip(ductape, 'dev'));
if (rabbitUrl === '') console.log('rabbitmq broker: skipped (set CLOUDAMQP_URL in .env.local)');
// The Redis broker is not exercised: a real connection to Upstash crashes the process (ductape-emails#34),
// and events.testConnection cannot test any broker (ductape-emails#41).
console.log(`${BROKER_TAG}: registered only; unusable until ductape-emails#34 is fixed`);
await ductape.close();
// Consumers keep sockets open after close().
process.exit(0);

async function ensureDatabase(client: Client): Promise<string> {
  const existing: unknown = await client.databases.fetch(settings.product, DATABASE_TAG).catch(() => null);
  if (existing !== null && existing !== undefined) return 'already registered';
  await client.databases.create({
    product: settings.product,
    name: 'ShowTape Postgres',
    tag: DATABASE_TAG,
    type: DatabaseType.POSTGRESQL,
    // `description` is typed as optional but the server refuses it (ductape-emails#39).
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
  // The server requires `channel`, which RedisConfig does not declare (ductape-emails#39).
  const config = (): object => ({ ...redisBrokerConnection(urls.REDIS_URL), channel: 'showtape' });
  // Topics are added one by one later: the server refuses `topics` here, even empty (ductape-emails#39).
  await client.events.create({
    product: settings.product,
    name: 'ShowTape Redis',
    tag: BROKER_TAG,
    description: 'Upstash Redis (TLS only) as the event broker.',
    // A fresh config per environment: the SDK swaps the password for a secret reference in place,
    // so a shared object would point stg and prd at the dev secret (Ductape-LLC/ductape-emails#35).
    envs: ENVIRONMENTS.map((slug) => ({ slug, type: 'redis', config: config() }) as never),
  });
  return 'registered';
}

/**
 * `testConnection` cannot succeed after `connect` (its context holds the unresolved secret
 * reference: ductape-emails#36), so the real check is a call that reaches Postgres.
 */
async function testDatabase(client: Client, env: string): Promise<string> {
  const target = { product: settings.product, database: DATABASE_TAG, env };
  await client.databases.connect(target);
  const probe = JSON.stringify(await client.databases.testConnection(target));
  const tables = await client.databases.listTables();
  await client.databases.disconnect();
  return `reached Postgres (${String(tables.length)} tables); testConnection said ${probe}`;
}

async function ensureRabbitBroker(client: Client, url: string): Promise<string> {
  const existing: unknown = await client.events.fetch(settings.product, RABBITMQ_TAG).catch(() => null);
  if (existing !== null && existing !== undefined) return 'already registered';
  await client.events.create({
    product: settings.product,
    name: 'ShowTape RabbitMQ',
    tag: RABBITMQ_TAG,
    description: 'CloudAMQP RabbitMQ (amqps) as the event broker.',
    // A fresh config per environment, for the same reason as the Redis broker (ductape-emails#35).
    envs: ENVIRONMENTS.map((slug) => ({ slug, type: 'rabbitmq', config: { url } }) as never),
  });
  return 'registered';
}

async function ensureProbeTopic(client: Client): Promise<string> {
  const broker = await client.events.fetch(settings.product, RABBITMQ_TAG);
  if (broker.topics.some((topic) => topic.tag === PROBE_TOPIC)) return 'already registered';
  // `idempotent` is typed optional but the server requires it (ductape-emails#39).
  await client.events.topics.create(settings.product, {
    name: 'ShowTape probe',
    tag: `${RABBITMQ_TAG}:${PROBE_TOPIC}`,
    description: 'Connectivity probe used by setup:resources.',
    sample: { id: 'probe' },
    idempotent: false,
  });
  return 'registered';
}

/** Consumes, then produces one message, and waits for it: testConnection cannot do this (ductape-emails#41). */
async function roundTrip(client: Client, env: string): Promise<string> {
  const id = `probe-${env}-${String(Date.now())}`;
  const event = `${RABBITMQ_TAG}:${PROBE_TOPIC}`;
  const started = Date.now();
  let delivered: (outcome: string) => void = () => undefined;
  const arrived = new Promise<string>((resolve) => {
    delivered = resolve;
  });
  const callback = (message: object): Promise<void> => {
    if (JSON.stringify(message).includes(id)) delivered(`delivered in ${String(Date.now() - started)}ms`);
    return Promise.resolve();
  };
  // Awaited before producing: overlapping calls race in the SDK's RabbitMQ connect() (ductape-emails#42).
  await client.events.consume({ product: settings.product, env, event, callback });
  await client.events.produce({ product: settings.product, env, event, message: { id } });
  return Promise.race([arrived, timeoutAfter(ROUND_TRIP_TIMEOUT_MS)]);
}

function timeoutAfter(milliseconds: number): Promise<string> {
  const reason = `FAILED: not delivered within ${String(milliseconds / 1000)}s`;
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(reason);
    }, milliseconds);
  });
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
  return text.replace(/(postgres(?:ql)?|rediss?|amqps?):\/\/[^\s"']+/g, '$1://[redacted]');
}
