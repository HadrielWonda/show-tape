import type { FaultRule } from './fault-rule.js';
import { seededRandom } from './seeded-random.js';

interface ActiveRule {
  readonly rule: FaultRule;
  remaining: number;
}

/** Decides which faults hit a request. Deterministic for a given seed and request order. */
export class FaultEngine {
  #rules: ActiveRule[] = [];
  #random = seededRandom(1);

  /** Replaces every rule and restarts the random sequence. */
  configure(rules: readonly FaultRule[], seed = 1): void {
    this.#rules = rules.map((rule) => ({ rule, remaining: rule.times ?? Number.POSITIVE_INFINITY }));
    this.#random = seededRandom(seed);
  }

  /**
   * The faults that hit this request. Each hit uses up one of the rule's `times`.
   *
   * @param method - HTTP method.
   * @param path - Request path.
   */
  faultsFor(method: string, path: string): readonly FaultRule[] {
    const request = `${method} ${path}`;
    const hits = this.#rules.filter(
      (active) => request.startsWith(active.rule.route) && this.#strikes(active),
    );
    return hits.map((active) => active.rule);
  }

  #strikes(active: ActiveRule): boolean {
    if (active.remaining <= 0) return false;
    if (this.#random() * 100 >= (active.rule.percent ?? 100)) return false;
    active.remaining -= 1;
    return true;
  }
}
