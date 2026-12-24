import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DuctapeSettings } from './ductape-settings.js';

const constructed = vi.hoisted(() => [] as unknown[]);

vi.mock('@ductape/sdk', () => ({
  default: vi.fn(function construct(init: unknown) {
    constructed.push(init);
  }),
}));

const { createDuctapeClient } = await import('./ductape-client.js');

const SETTINGS: DuctapeSettings = {
  accessKey: 'fake-access-key',
  workspaceId: 'workspace-id',
  publishableKey: 'fake-publishable-key',
  product: 'workspace:product',
  env: 'stg',
};

beforeEach(() => {
  constructed.length = 0;
});

describe('createDuctapeClient', () => {
  it('passes the product and environment, with runtime sync on by default', () => {
    createDuctapeClient(SETTINGS);

    expect(constructed).toEqual([
      { accessKey: 'fake-access-key', product: 'workspace:product', env: 'stg', runtime_sync: true },
    ]);
  });

  it('passes the runtime sync switch and the Redis URL when given', () => {
    createDuctapeClient(SETTINGS, { runtimeSync: false, redisUrl: 'rediss://example.invalid:6379' });

    expect(constructed[0]).toMatchObject({ runtime_sync: false, redis_url: 'rediss://example.invalid:6379' });
  });
});
