import { Client } from 'pg';

/** One Postgres database per Ductape environment, as setup-resources expects. */
const NAMES = ['showtape_dev', 'showtape_stg', 'showtape_prd'] as const;

/**
 * Creates the databases that do not exist yet; leaves the others alone.
 *
 * @param connectionString - Any database on the same server. Not a pooled one, which can refuse this.
 */
export async function createDatabases(connectionString: string): Promise<readonly string[]> {
  const client = new Client({ connectionString });
  await client.connect();
  return createMissing(client).finally(async () => client.end());
}

async function createMissing(client: Client): Promise<readonly string[]> {
  const { rows } = await client.query<{ datname: string }>('SELECT datname FROM pg_database');
  const missing = NAMES.filter((name) => !rows.some(({ datname }) => datname === name));
  for (const name of missing) await client.query(`CREATE DATABASE ${name}`);
  return missing;
}
