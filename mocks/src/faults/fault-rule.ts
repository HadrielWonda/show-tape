/** One injected fault. `route` is `METHOD /path-prefix`; a rule applies to every request that starts with it. */
export interface FaultRule {
  readonly route: string;
  readonly kind: 'status' | 'delay' | 'drop-after-commit' | 'duplicate-webhook' | 'hold-webhook';
  /** HTTP status to answer with (`status`). */
  readonly status?: number;
  /** Milliseconds to wait before answering (`delay`) or before delivering (`hold-webhook`). */
  readonly milliseconds?: number;
  /** Extra deliveries (`duplicate-webhook`); 1 by default. */
  readonly copies?: number;
  /** How many matching requests the rule hits before it wears out; unlimited when absent. */
  readonly times?: number;
  /** Share of matching requests it hits, 0 to 100; 100 by default. */
  readonly percent?: number;
}
