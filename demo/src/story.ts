/** Tells the audience one thing that just happened. */
export type Tell = (happened: string) => void;

/** One capability of Ductape, shown live. */
export interface Demo {
  /** Matches the track on the website. */
  readonly id: string;
  /** Environment variables this demo cannot do without. */
  readonly needs: readonly string[];
  /** Registers whatever is missing in the workspace. Runs once, when the demo starts. */
  readonly prepare: () => Promise<void>;
  /**
   * Makes the real calls. Returns the outcome in one sentence, and throws when it is not the one
   * promised, so the website never shows a success that did not happen.
   */
  readonly run: (tell: Tell, input: string) => Promise<string>;
}

/** Stops a demo whose promise did not hold. */
export function promise(isKept: boolean, seen: string): void {
  if (!isKept) throw new Error(`Not what was promised: ${seen}`);
}
