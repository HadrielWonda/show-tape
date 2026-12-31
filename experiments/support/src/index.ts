import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeError, Experiment, quietly, type ExperimentIdentity } from '@showtape/harness';
import {
  createDuctapeClient,
  loadLocalEnvironment,
  readDuctapeSettings,
  type Client,
  type ClientOptions,
} from '@showtape/platform';

const REPOSITORY = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const RESULTS = join(REPOSITORY, 'docs', 'results');

loadLocalEnvironment(REPOSITORY);

/** Validated Ductape settings, read once. */
export const settings = readDuctapeSettings();

/** The product and environment most SDK calls want repeated on each call (ductape-emails#37). */
export const target = { product: settings.product, env: settings.env } as const;

/** The installed `@ductape/sdk` version, so every result says what it was measured on. */
export const sdkVersion = readSdkVersion();

/** A client for the target; runtime sync is off so nothing runs behind a check's back. */
export function openClient(options: ClientOptions = {}): Client {
  return createDuctapeClient(settings, { runtimeSync: false, ...options });
}

/** A label no other run uses, so checks never see each other's data. */
export function unique(label: string): string {
  return `${label}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

/** Resolves after a delay. */
export async function sleep(milliseconds: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, milliseconds));
}

/**
 * Repeats a read until it holds: Ductape's catalogue can take seconds to show what was just written.
 *
 * @param read - Returns whether the write is visible yet; an error counts as "not yet".
 * @param milliseconds - How long to keep trying.
 */
export async function eventually(read: () => Promise<boolean>, milliseconds = 15_000): Promise<void> {
  const deadline = Date.now() + milliseconds;
  while (!(await read().catch(() => false))) {
    if (Date.now() > deadline) throw new Error(`not visible after ${String(milliseconds)} ms`);
    await sleep(500);
  }
}

/**
 * Runs one experiment, saves its report to `docs/results` and exits (consumers and pools keep Node alive).
 *
 * @param subject - Experiment id, also the file name; or the id with what was tested, when that is not the TypeScript SDK.
 * @param title - What it is about.
 * @param body - Runs the checks.
 */
export async function runExperiment(
  subject: string | Omit<ExperimentIdentity, 'title'>,
  title: string,
  body: (experiment: Experiment) => Promise<void>,
): Promise<never> {
  const tested =
    typeof subject === 'string' ? { id: subject, sdk: 'typescript' as const, sdkVersion } : subject;
  const { id } = tested;
  // SDK bugs surface as unhandled events (ductape-emails#34, #42); note them instead of losing the report.
  process.on('uncaughtException', (error) => {
    process.stderr.write(`UNCAUGHT in ${id}: ${error.message}\n`);
  });
  process.on('unhandledRejection', (reason) => {
    process.stderr.write(
      `UNHANDLED in ${id}: ${reason instanceof Error ? reason.message : String(reason)}\n`,
    );
  });
  const experiment = new Experiment({ ...tested, title });
  await body(experiment).catch((error: unknown) => {
    process.stderr.write(`STOPPED ${id}: ${describeError(error)}\n`);
    process.exit(1);
  });
  const { checks } = experiment.save(RESULTS);
  const passed = checks.filter((check) => check.verdict === 'pass').length;
  console.log(`\n${id}: ${String(passed)}/${String(checks.length)} passed`);
  process.exit(0);
}

/** Runs setup calls without the SDK's log noise. */
export const setup = quietly;

function readSdkVersion(): string {
  const entry = createRequire(import.meta.url).resolve('@ductape/sdk/package.json');
  return (JSON.parse(readFileSync(entry, 'utf8')) as { version: string }).version;
}
