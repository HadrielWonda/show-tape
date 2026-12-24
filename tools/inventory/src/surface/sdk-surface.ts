import type { PublicMethod } from './public-method.js';

/** The language of an SDK, as the matrix columns name it. */
export type SdkLanguage = 'typescript' | 'dotnet';

/** Everything one SDK version exposes, as read from its installed package. */
export interface SdkSurface {
  readonly sdk: SdkLanguage;
  readonly package: string;
  readonly version: string;
  readonly methods: readonly PublicMethod[];
}
