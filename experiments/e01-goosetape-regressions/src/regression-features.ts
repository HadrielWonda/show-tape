import type { IDefineFeatureOptions, IFeatureContext } from '@ductape/sdk';
import { regressionFunctions } from './regression-functions.js';

/** Input both regression features take. */
export interface AttemptInput {
  readonly attempt_key: string;
  readonly failures_before_success: number;
}

const SAMPLE: AttemptInput = { attempt_key: 'sample', failures_before_success: 0 };
const INPUT_SCHEMA = {
  attempt_key: { type: 'string', required: true },
  failures_before_success: { type: 'number', required: true },
};

/** The function client types operations as optional; fail fast if one is missing. */
function operation<T>(candidate: T | undefined, name: string): T {
  if (candidate === undefined)
    throw new Error(`Portable function operation "${name}" is not in the contract.`);
  return candidate;
}

/** Feature tags, prefixed so they are easy to find and remove in the shared GooseTape product. */
export const FLAKY_FEATURE = 'showtape_e01_flaky_step';
export const FAILING_FEATURE = 'showtape_e01_failing_step';

/**
 * One step calling `flaky`, declared with `retries: 2`, exactly as in #31: it should survive
 * up to two failures if step retries are applied to function steps.
 */
export function flakyStepFeature(product: string): IDefineFeatureOptions<AttemptInput> {
  return {
    product,
    tag: FLAKY_FEATURE,
    name: 'ShowTape E01 flaky step',
    description: 'Regression for Ductape-LLC/ductape-emails#31: step retries on function steps.',
    controlFlowMode: 'portable',
    recordInput: SAMPLE,
    input: INPUT_SCHEMA,
    handler: async (ctx: IFeatureContext<AttemptInput>): Promise<unknown> => {
      const functions = ctx.functions.use(regressionFunctions);
      const flaky = operation(functions.flaky, 'flaky');
      return ctx.step(
        'call-flaky',
        async () =>
          flaky({
            attempt_key: ctx.input.attempt_key,
            failures_before_success: ctx.input.failures_before_success,
          }),
        undefined,
        { retries: 2, retry_interval: 500, retry_backoff: 'constant', timeout: 10_000 },
      );
    },
  };
}

/**
 * One step that always fails, with no rollback handler anywhere, as in #32: nothing can be
 * rolled back, so the run should end `failed`, not `rolled_back`.
 */
export function failingStepFeature(product: string): IDefineFeatureOptions<AttemptInput> {
  return {
    product,
    tag: FAILING_FEATURE,
    name: 'ShowTape E01 failing step',
    description:
      'Regression for Ductape-LLC/ductape-emails#32: status after a failure with nothing to roll back.',
    controlFlowMode: 'portable',
    recordInput: SAMPLE,
    input: INPUT_SCHEMA,
    handler: async (ctx: IFeatureContext<AttemptInput>): Promise<unknown> => {
      const functions = ctx.functions.use(regressionFunctions);
      const alwaysFails = operation(functions['always-fails'], 'always-fails');
      return ctx.step('call-always-fails', async () =>
        alwaysFails({
          attempt_key: ctx.input.attempt_key,
        }),
      );
    },
  };
}
