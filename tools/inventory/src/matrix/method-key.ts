/**
 * Normalises a method name so the same operation matches across SDKs: C#'s `ResumeAsync`,
 * TypeScript's `resume` and a .NET `Resume` all become `resume`.
 *
 * @param methodName - The name as the SDK spells it.
 * @returns The lower-camel name without an `Async` suffix.
 */
export function methodKey(methodName: string): string {
  const withoutAsync = methodName.length > 'Async'.length ? methodName.replace(/Async$/, '') : methodName;
  return withoutAsync.charAt(0).toLowerCase() + withoutAsync.slice(1);
}
