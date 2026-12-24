/**
 * Reads environment variables that must all be present, failing once with every missing name
 * instead of on the first one, so a fresh setup is fixed in one pass.
 *
 * @param names - The variables to read.
 * @param purpose - What they configure, for the error message (for example `Ductape`).
 * @param source - Where to read from; `process.env` by default (tests pass their own).
 * @returns The values, keyed by name.
 * @throws {Error} Naming every missing or blank variable.
 */
export function readRequiredVariables<Name extends string>(
  names: readonly Name[],
  purpose: string,
  source: NodeJS.ProcessEnv = process.env,
): Readonly<Record<Name, string>> {
  const missing = names.filter((name) => (source[name] ?? '').trim() === '');
  if (missing.length > 0) {
    throw new Error(
      `${purpose} is not configured: set ${missing.join(', ')} in .env.local (see .env.example).`,
    );
  }
  return Object.fromEntries(names.map((name) => [name, (source[name] ?? '').trim()])) as Record<Name, string>;
}
