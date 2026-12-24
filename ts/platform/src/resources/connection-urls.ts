/** The host, port and password Ductape's Redis broker config takes (it has no TLS or username field). */
export interface RedisBrokerConnection {
  readonly host: string;
  readonly port: number;
  readonly password: string;
}

/**
 * Points a Postgres connection URL at another database on the same server, keeping the
 * credentials and query (`sslmode`, `channel_binding`) as they are.
 *
 * @param baseUrl - A `postgresql://` URL.
 * @param database - The database name to use instead.
 * @returns The new URL.
 * @throws {Error} When the URL is not a Postgres URL.
 */
export function databaseUrlFor(baseUrl: string, database: string): string {
  const url = new URL(baseUrl);
  if (!['postgresql:', 'postgres:'].includes(url.protocol)) throw new Error('Expected a postgresql:// URL.');
  url.pathname = `/${database}`;
  return url.toString();
}

/**
 * Splits a `redis://` or `rediss://` URL into the fields of Ductape's Redis broker config.
 *
 * @param redisUrl - The Redis URL.
 * @returns Host, port (6379 when absent) and the decoded password.
 * @throws {Error} When the URL is not a Redis URL.
 */
export function redisBrokerConnection(redisUrl: string): RedisBrokerConnection {
  const url = new URL(redisUrl);
  if (!['redis:', 'rediss:'].includes(url.protocol)) throw new Error('Expected a redis:// or rediss:// URL.');
  return { host: url.hostname, port: Number(url.port || '6379'), password: decodeURIComponent(url.password) };
}
