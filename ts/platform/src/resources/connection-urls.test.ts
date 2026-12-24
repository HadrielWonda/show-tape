import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { databaseUrlFor, redisBrokerConnection } from './connection-urls.js';

const NEON = 'postgresql://owner:fake%40secret@ep-x-pooler.us-east-1.aws.neon.tech/neondb?sslmode=require';

describe('databaseUrlFor', () => {
  it('swaps only the database name', () => {
    expect(databaseUrlFor(NEON, 'showtape_dev')).toBe(
      'postgresql://owner:fake%40secret@ep-x-pooler.us-east-1.aws.neon.tech/showtape_dev?sslmode=require',
    );
  });

  it('keeps everything but the path, for any database name', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^[a-z_][a-z0-9_]{0,30}$/), (name) => {
        const url = new URL(databaseUrlFor(NEON, name));
        const base = new URL(NEON);
        expect([url.pathname, url.host, url.password, url.search]).toEqual([
          `/${name}`,
          base.host,
          base.password,
          base.search,
        ]);
      }),
    );
  });

  it('refuses a URL that is not Postgres', () => {
    expect(() => databaseUrlFor('mysql://host/db', 'other')).toThrow('Expected a postgresql:// URL.');
  });
});

describe('redisBrokerConnection', () => {
  it('reads host, port and the decoded password', () => {
    expect(redisBrokerConnection('rediss://default:fake%2Fsecret@example.upstash.io:6380')).toEqual({
      host: 'example.upstash.io',
      port: 6380,
      password: 'fake/secret',
    });
  });

  it('defaults the port to 6379', () => {
    expect(redisBrokerConnection('redis://:pw@localhost').port).toBe(6379);
  });

  it('refuses a URL that is not Redis', () => {
    expect(() => redisBrokerConnection('https://example.com')).toThrow(
      'Expected a redis:// or rediss:// URL.',
    );
  });
});
