import type { Client } from '@showtape/platform';
import { settings, target } from '@showtape/experiment-support';

/** One HTTP call a provider offers, with a sample Ductape learns the schema from. */
export interface ProviderAction {
  readonly tag: string;
  readonly method: 'GET' | 'POST';
  readonly resource: string;
  readonly body?: Record<string, unknown>;
  readonly params?: Record<string, unknown>;
  readonly query?: Record<string, unknown>;
  readonly headers?: Record<string, unknown>;
  /** A sample success response. */
  readonly response?: Record<string, unknown>;
}

/** A provider as a Ductape app. */
export interface ProviderApp {
  readonly name: string;
  readonly baseUrl: string;
  readonly actions: readonly ProviderAction[];
}

const WORKSPACE = settings.product.split(':')[0] ?? '';

/** The app's tag, as the workspace scopes it. */
export function appTag(app: ProviderApp): string {
  return `${WORKSPACE}:${app.name}`;
}

/** The tag a product uses to call the app: the app's tag plus the workspace. */
export function accessTag(app: ProviderApp): string {
  return `${appTag(app)}:${WORKSPACE}`;
}

/** Creates whatever is missing: the app, its `dev` environment, its actions, and its link to the product. */
export async function ensureProviderApp(client: Client, app: ProviderApp): Promise<string> {
  const tag = appTag(app);
  await ensureApp(client, app);
  await ensureEnvironment(client, app);
  for (const action of app.actions) await ensureAction(client, tag, action);
  await client.product.apps.connect(target.product, tag);
  const linked = await client.product.apps.list(target.product);
  if (!linked.some((candidate) => candidate.access_tag === accessTag(app)))
    await client.product.apps.add(target.product, {
      access_tag: accessTag(app),
      envs: [{ app_env_slug: 'dev', product_env_slug: target.env, variables: portVariables(app.baseUrl) }],
    });
  return accessTag(app);
}

/**
 * SDK 0.7.4 reads a trailing `:4101` in a base URL as a `:key` placeholder and demands a value for
 * it, so the port is passed as a variable that puts itself back.
 */
function portVariables(baseUrl: string): { key: string; value: string }[] {
  const { port } = new URL(baseUrl);
  return port ? [{ key: port, value: `:${port}` }] : [];
}

async function ensureApp(client: Client, app: ProviderApp): Promise<void> {
  const existing = await client.app.fetch(appTag(app)).catch(() => null);
  if (existing) return;
  await client.app.create({ app_name: app.name, description: `ShowTape mock: ${app.name}` });
}

async function ensureEnvironment(client: Client, app: ProviderApp): Promise<void> {
  const tag = appTag(app);
  const environments = await client.app.environments.list(tag);
  if (environments.some((environment) => environment.slug === 'dev')) {
    await client.app.environments.update(tag, 'dev', { base_url: app.baseUrl });
    return;
  }
  await client.app.environments.create(tag, {
    env_name: 'development',
    slug: 'dev',
    description: 'ShowTape mock on this machine',
    base_url: app.baseUrl,
    active: true,
  });
}

async function ensureAction(client: Client, tag: string, action: ProviderAction): Promise<void> {
  const { body, params, query, headers, response, ...rest } = action;
  await client.api.create(tag, {
    ...rest,
    name: action.tag,
    description: `ShowTape: ${action.tag}`,
    request_type: 'application/json',
    ...(body ? { body: sample(body) } : {}),
    ...(params ? { params: sample(params) } : {}),
    ...(query ? { query: sample(query) } : {}),
    ...(headers ? { headers: sample(headers) } : {}),
    ...(response ? { response: { success: true, status_code: '202', body: response } } : {}),
  } as never);
}

function sample(value: Record<string, unknown>): { type: 'json'; sample: Record<string, unknown> } {
  return { type: 'json', sample: value };
}
