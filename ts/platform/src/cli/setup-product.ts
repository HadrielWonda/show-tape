import { createDuctapeClient, type Client } from '../ductape/ductape-client.js';
import { readDuctapeSettings } from '../ductape/ductape-settings.js';
import { loadLocalEnvironment } from '../configuration/local-environment.js';

/**
 * Creates the ShowTape product and its dev, stg and prd environments, if they are missing.
 *
 * Idempotent: anything that already exists is left alone. Ductape derives the product tag from
 * the name (`<workspace-tag>:<name>`); the tag it settles on is printed, so DUCTAPE_PRODUCT can
 * be checked against it.
 *
 * Usage: `npm run setup:product`
 */
const PRODUCT_DESCRIPTION =
  'ShowTape: a stress test of every Ductape capability, through the TypeScript and C# SDKs.';

/** Ductape environment slugs are exactly three characters. */
const ENVIRONMENTS = [
  { slug: 'dev', name: 'Development' },
  { slug: 'stg', name: 'Staging' },
  { slug: 'prd', name: 'Production' },
] as const;

loadLocalEnvironment();
const settings = readDuctapeSettings();
// Runtime sync would try to load the very product this command is about to create.
const ductape = createDuctapeClient(settings, { runtimeSync: false });

const productTag = await ensureProduct(ductape, settings.product);
for (const environment of ENVIRONMENTS) {
  await ensureEnvironment(ductape, productTag, environment);
}
console.log(`\nSetup complete for ${productTag}.`);
await ductape.close();

async function ensureProduct(client: Client, configuredTag: string): Promise<string> {
  // Typed as never null, but documented as "null if not found": treat both as missing.
  const existing: unknown = await client.product.fetch(configuredTag).catch(() => null);
  if (existing !== null && existing !== undefined) {
    console.log(`Product "${configuredTag}" already exists; leaving it as is.`);
    return configuredTag;
  }
  const name = configuredTag.split(':').at(-1) ?? configuredTag;
  console.log(`Creating product "${name}"...`);
  const created = await client.product.create({ name, description: PRODUCT_DESCRIPTION } as Parameters<
    typeof client.product.create
  >[0]);
  const tag = (created as { tag?: string }).tag ?? configuredTag;
  console.log(`  created with tag "${tag}"`);
  if (tag !== configuredTag) console.warn(`  NOTE: set DUCTAPE_PRODUCT=${tag} in .env.local`);
  return tag;
}

async function ensureEnvironment(
  client: Client,
  product: string,
  environment: (typeof ENVIRONMENTS)[number],
): Promise<void> {
  const existing = await client.product.environments.list(product);
  if (existing.some((entry) => entry.slug === environment.slug)) {
    console.log(`Environment "${environment.slug}" already exists; leaving it as is.`);
    return;
  }
  console.log(`Creating environment "${environment.slug}"...`);
  await client.product.environments.create(product, {
    env_name: environment.name,
    slug: environment.slug,
    description: `ShowTape ${environment.name} environment.`,
    active: true,
  });
  console.log('  created.');
}
