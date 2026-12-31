/** A work item, as far as the checks read it. */
export interface WorkItem {
  readonly ref: string;
  readonly title: string;
  readonly status: string;
  readonly critical: boolean;
  readonly outcome: string | null;
  readonly artifacts: readonly { readonly kind: string; readonly meta: unknown }[];
}

/** One entry of an item's history. */
export interface WorkEvent {
  readonly type: string;
  readonly actor: { readonly type: string };
}
