import { asText } from './as-text.js';
import { ClaimFailed } from './claim-failed.js';

/**
 * Fails the running check unless the claim holds.
 *
 * @param holds - Whether the observed behaviour matches the claim.
 * @param observed - What was observed, for the report.
 * @throws {ClaimFailed} When it does not hold.
 */
export function expectClaim(holds: boolean, observed: string): asserts holds {
  if (!holds) throw new ClaimFailed(observed);
}

/**
 * Asserts that an operation is refused, and returns the refusal.
 *
 * @param operation - The call that must not succeed.
 * @param description - What succeeding would mean, for the report.
 * @returns The error it was refused with.
 * @throws {ClaimFailed} When the call succeeds.
 */
export async function expectRefusal(
  operation: () => Promise<unknown>,
  description: string,
): Promise<unknown> {
  const outcome = await operation().then(
    (value) => ({ refused: false, value }),
    (error: unknown) => ({ refused: true, value: error }),
  );
  expectClaim(outcome.refused, `${description}: not refused, returned ${asText(outcome.value)}`);
  return outcome.value;
}
