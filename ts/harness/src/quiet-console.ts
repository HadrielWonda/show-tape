/**
 * Runs an action with `console.log`, `info`, `warn` and `debug` silenced, because the SDK logs every internal
 * step to stdout (ductape-emails#35) and would bury the results.
 *
 * @param action - What to run quietly.
 * @returns The action's result. The console is restored even when it throws.
 */
export async function quietly<Result>(action: () => Promise<Result>): Promise<Result> {
  const original = {
    log: console.log,
    info: console.info,
    warn: console.warn,
    debug: console.debug,
    error: console.error,
  };
  const silent = (): void => undefined;
  Object.assign(console, { log: silent, info: silent, warn: silent, debug: silent, error: silent });
  try {
    return await action();
  } finally {
    Object.assign(console, original);
  }
}
