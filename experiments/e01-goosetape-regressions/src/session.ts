import type { IDefineFeatureOptions, IExecuteFeatureOptions, IFeatureExecutionResult } from '@ductape/sdk';
import {
  createDuctapeClient,
  loadLocalEnvironment,
  readDuctapeSettings,
  type Client,
  type ClientOptions,
  type DuctapeSettings,
} from '@showtape/platform';
import { failingStepFeature, flakyStepFeature, type AttemptInput } from './regression-features.js';
import { registerRegressionFunctions } from './regression-functions.js';

loadLocalEnvironment();
registerRegressionFunctions();

/** Settings shared by every check. */
export const settings: DuctapeSettings = readDuctapeSettings();

/** Opens a client; each check closes its own. */
export function openClient(options: ClientOptions = {}): Client {
  return createDuctapeClient(settings, options);
}

/** Publishes both regression features; safe to repeat. */
export async function publishRegressionFeatures(client: Client): Promise<void> {
  for (const definition of [flakyStepFeature(settings.product), failingStepFeature(settings.product)]) {
    await client.feature.define(definition as IDefineFeatureOptions<unknown>);
  }
}

/**
 * Executes a feature with product and env passed explicitly. They should not be needed (the
 * client was built with both), but on 0.7.4 `execute` ignores the client defaults and calls
 * `/init/undefined`; see the report's new findings.
 */
export async function execute(
  client: Client,
  tag: string,
  input: AttemptInput,
): Promise<IFeatureExecutionResult> {
  const options = { product: settings.product, env: settings.env, tag, input };
  return client.feature.execute(options as unknown as IExecuteFeatureOptions);
}

/** A unique attempt key, so function call counts never mix between runs. */
export function freshKey(label: string): string {
  return `${label}-${String(Date.now())}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Describes an error without headers, query strings or credentials. */
export function describeError(error: unknown): string {
  const failure = error as HttpFailure;
  if (failure.response === undefined) return String(failure.message ?? error);
  return `${routeOf(failure)} -> HTTP ${String(failure.response.status)} ${bodyOf(failure.response.data)}`;
}

interface HttpFailure {
  config?: { method?: string; url?: string };
  response?: { status?: number; data?: unknown };
  message?: string;
}

/** The method and path of a failed request; the query string can carry keys, so it is dropped. */
function routeOf(failure: HttpFailure): string {
  const path = String(failure.config?.url).split('?')[0] ?? '';
  return `${String(failure.config?.method).toUpperCase()} ${path}`;
}

function bodyOf(data: unknown): string {
  const body = typeof data === 'string' ? data : JSON.stringify(data);
  return body.replace(/\s+/g, ' ').slice(0, 160);
}
