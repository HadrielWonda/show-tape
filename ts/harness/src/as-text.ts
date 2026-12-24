/**
 * Turns any value into one readable string: strings as they are, the rest as JSON.
 *
 * @param value - Any value, including ones JSON cannot represent.
 * @returns The text.
 */
export function asText(value: unknown): string {
  if (typeof value === 'string') return value;
  const json = JSON.stringify(value) as string | undefined;
  return json ?? String(value);
}
