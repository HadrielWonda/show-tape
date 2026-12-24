import { defineFunctions, portableFunctions, type PortableJsonSchema } from '@ductape/sdk';

/**
 * In-process portable functions for the regression features. The `local` transport runs the
 * handler inside this process, so no function host is needed and every call can be counted.
 *
 * `flaky` fails `failures_before_success` times per `attempt_key`, then succeeds: with step
 * retries applied, a step calling it completes; without them, the first failure fails the run.
 * `always-fails` never succeeds.
 */
const callCounts = new Map<string, number>();

/** How many times each function was called, keyed by `operation:attempt_key`. */
export function callsTo(operation: string, attemptKey: string): number {
  return callCounts.get(`${operation}:${attemptKey}`) ?? 0;
}

function count(operation: string, attemptKey: string): number {
  const calls = callsTo(operation, attemptKey) + 1;
  callCounts.set(`${operation}:${attemptKey}`, calls);
  return calls;
}

const attemptInput: PortableJsonSchema = {
  type: 'object',
  properties: { attempt_key: { type: 'string' }, failures_before_success: { type: 'integer' } },
  required: ['attempt_key'],
};

const callsOutput: PortableJsonSchema = { type: 'object', properties: { calls: { type: 'integer' } } };

export const regressionFunctions = defineFunctions({
  namespace: 'showtape.e01',
  version: '1',
  description: 'ShowTape E01 regression helpers: a function that fails on demand.',
  operations: {
    flaky: {
      input: attemptInput,
      output: callsOutput,
      idempotent: true,
      timeout_ms: 10_000,
      transports: [{ type: 'local' }],
      handler: (input: { attempt_key: string; failures_before_success?: number }) => {
        const calls = count('flaky', input.attempt_key);
        if (calls <= (input.failures_before_success ?? 0)) throw new Error(`flaky failure ${String(calls)}`);
        return { calls };
      },
    },
    'always-fails': {
      input: attemptInput,
      output: callsOutput,
      timeout_ms: 10_000,
      transports: [{ type: 'local' }],
      handler: (input: { attempt_key: string }) => {
        const calls = count('always-fails', input.attempt_key);
        throw new Error(`always fails (call ${String(calls)})`);
      },
    },
  },
});

/** Registers the local handlers in this process; features cannot call them until this runs. */
export function registerRegressionFunctions(): void {
  portableFunctions.register(regressionFunctions);
}
