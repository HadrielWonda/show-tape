/**
 * One public method of an SDK. The same shape for both SDKs, so the .NET inventory's JSON and
 * the TypeScript reader's output can be merged directly.
 */
export interface PublicMethod {
  /** TypeScript: the `dist` sub-folder, such as `features/types`. .NET: the namespace. */
  readonly namespace: string;
  /** The declaring class or interface. */
  readonly typeName: string;
  /** The method name exactly as the SDK spells it. */
  readonly methodName: string;
  /** Parameters and return type, for human reading only. */
  readonly signature: string;
}
