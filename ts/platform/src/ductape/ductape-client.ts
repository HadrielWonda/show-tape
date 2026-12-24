import DuctapeModule from '@ductape/sdk';
import type DuctapeClient from '@ductape/sdk/dist/index';
import type { DuctapeSettings } from './ductape-settings.js';

/**
 * The SDK client constructor, typed from the CommonJS declarations.
 *
 * The SDK's ESM typings (`dist/index.d.mts`) declare the default export as `typeof sdk.default`,
 * where `sdk` is already the class. That type does not resolve, and with `skipLibCheck` it
 * silently becomes `any`, switching off type checking for every client call. Still present in
 * 0.7.4; reported as Ductape-LLC/ductape-emails#27.
 */
type DuctapeConstructor = new (init: ConstructorParameters<typeof DuctapeClient>[0]) => DuctapeClient;

// The package is CommonJS behind an ESM wrapper: the class arrives directly or under `default`.
// The casts are the #27 workaround: lint sees the broken ESM typing as an error type, so it would
// call them unnecessary and unsafe. Removing them brings the `any` client back.
/* eslint-disable @typescript-eslint/no-unnecessary-type-assertion */
const Ductape: DuctapeConstructor =
  (DuctapeModule as unknown as { default?: DuctapeConstructor }).default ??
  (DuctapeModule as unknown as DuctapeConstructor);
/* eslint-enable @typescript-eslint/no-unnecessary-type-assertion */

/** A configured SDK client. */
export type Client = DuctapeClient;

/** Options for {@link createDuctapeClient}. */
export interface ClientOptions {
  /**
   * Keep a runtime snapshot of the product in sync. Default true. Turn it off only when the
   * product may not exist yet: with sync on, the SDK loads the product while authenticating,
   * so even the call that would create it fails.
   */
  readonly runtimeSync?: boolean;
  /** `rediss://` URL; needed for jobs, dispatch and the Redis broker. */
  readonly redisUrl?: string;
}

/**
 * Creates an SDK client for the configured product and environment.
 *
 * @param settings - Validated Ductape settings.
 * @param options - Client options.
 * @returns The client.
 */
export function createDuctapeClient(settings: DuctapeSettings, options: ClientOptions = {}): Client {
  return new Ductape({
    accessKey: settings.accessKey,
    product: settings.product,
    env: settings.env,
    runtime_sync: options.runtimeSync ?? true,
    ...(options.redisUrl === undefined ? {} : { redis_url: options.redisUrl }),
  });
}
