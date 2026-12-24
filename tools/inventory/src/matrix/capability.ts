/**
 * Ductape's 20 capabilities, as its own catalogue names them (`ductape migration-capabilities`),
 * plus `functions` and `deploy`, which the SDKs expose but that catalogue leaves out, and
 * `frontend` for the browser SDKs (`@ductape/client`, `@ductape/react`, `@ductape/vue`; not yet
 * inventoried, see docs/PLAN.md), and `internal` for SDK plumbing (HTTP clients, parsers, runtime)
 * that callers are not meant to use.
 */
export const CAPABILITIES = [
  'actions',
  'agents',
  'cache',
  'cloud',
  'databases',
  'events',
  'features',
  'graphs',
  'imports',
  'jobs',
  'logs',
  'models',
  'notifications',
  'products',
  'resilience',
  'secrets',
  'sessions',
  'storage',
  'vectors',
  'warehouse',
  'functions',
  'deploy',
  'frontend',
  'internal',
] as const;

/** One capability name. */
export type Capability = (typeof CAPABILITIES)[number];

/**
 * Namespace segments that differ from the capability they belong to. Keys are lower case.
 * TypeScript segments are `dist` folders; .NET segments are the part after `Ductape.Sdk.`.
 */
const SEGMENT_ALIASES: Readonly<Record<string, Capability>> = {
  apps: 'actions',
  app: 'actions',
  api: 'actions',
  auths: 'actions',
  webhooks: 'actions',
  variables: 'actions',
  constants: 'actions',
  database: 'databases',
  brokers: 'events',
  workflows: 'features',
  feature: 'features',
  graph: 'graphs',
  vector: 'vectors',
  introspect: 'agents',
  product: 'products',
  caches: 'cache',
  ratelimit: 'resilience',
  quota: 'resilience',
  fallback: 'resilience',
  health: 'resilience',
};

const KNOWN = new Set<string>(CAPABILITIES);

/**
 * Maps a namespace to its capability, using its first meaningful segment.
 *
 * @param namespace - A TypeScript `dist` folder (`features/types`) or a .NET namespace (`Ductape.Sdk.Features.Executor`).
 * @returns The capability; `internal` for anything that is not a public capability.
 */
export function capabilityOf(namespace: string): Capability {
  const segment = (namespace.replace(/^Ductape\.Sdk\.?/, '').split(/[./]/)[0] ?? '').toLowerCase();
  const alias = SEGMENT_ALIASES[segment];
  if (alias !== undefined) return alias;
  return KNOWN.has(segment) ? (segment as Capability) : 'internal';
}
