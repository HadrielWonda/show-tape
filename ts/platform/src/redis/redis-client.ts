import { Redis } from '@upstash/redis';
import { readRequiredVariables } from '../configuration/required-variables.js';

const REST_VARIABLES = ['UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN'] as const;

/**
 * Creates the Upstash Redis client over HTTPS (REST), for ShowTape's own code. Values are
 * serialised automatically: pass numbers and objects, not JSON strings.
 *
 * Ductape's cache, broker and job queue do NOT use this client: they connect over TCP with
 * `REDIS_URL` (`rediss://`) to the same database.
 *
 * @param source - Where to read the credentials from; `process.env` by default.
 * @returns The client.
 * @throws {Error} Naming every missing variable, before any network call.
 */
export function createRedisClient(source: NodeJS.ProcessEnv = process.env): Redis {
  const values = readRequiredVariables(REST_VARIABLES, 'Upstash Redis', source);
  return new Redis({ url: values.UPSTASH_REDIS_REST_URL, token: values.UPSTASH_REDIS_REST_TOKEN });
}
