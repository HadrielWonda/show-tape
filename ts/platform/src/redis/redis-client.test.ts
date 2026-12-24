import { Redis } from '@upstash/redis';
import { describe, expect, it } from 'vitest';
import { createRedisClient } from './redis-client.js';

describe('createRedisClient', () => {
  it('builds a REST client from the two variables, without a network call', () => {
    const client = createRedisClient({
      UPSTASH_REDIS_REST_URL: 'https://example.invalid',
      UPSTASH_REDIS_REST_TOKEN: 'fake-token',
    });

    expect(client).toBeInstanceOf(Redis);
  });

  it('fails before connecting when the token is missing', () => {
    const create = (): unknown => createRedisClient({ UPSTASH_REDIS_REST_URL: 'https://example.invalid' });

    expect(create).toThrow('Upstash Redis is not configured: set UPSTASH_REDIS_REST_TOKEN');
  });
});
