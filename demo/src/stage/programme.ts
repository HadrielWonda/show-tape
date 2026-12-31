import { describeError } from '@showtape/harness';
import type { Demo, Tell } from '../story.js';

/** Whether a demo can be run, and why not. */
export interface Readiness {
  readonly id: string;
  readonly state: 'preparing' | 'ready' | 'unavailable';
  readonly reason?: string;
}

/** Who is watching a demo. */
export interface Audience {
  readonly input: string;
  readonly tell: Tell;
  /** Called when the demo's turn has come, which can be a while after asking for it. */
  readonly onStart?: () => void;
}

/** The demos, prepared together but run one at a time, because they share the stand-in providers. */
export class Programme {
  readonly #demos: ReadonlyMap<string, Demo>;
  readonly #readiness = new Map<string, Readiness>();
  #last: Promise<unknown> = Promise.resolve();

  constructor(demos: readonly Demo[]) {
    this.#demos = new Map(demos.map((demo) => [demo.id, demo]));
    for (const { id } of demos) this.#readiness.set(id, { id, state: 'preparing' });
  }

  /** What the website shows next to each demo. */
  readiness(): readonly Readiness[] {
    return [...this.#readiness.values()];
  }

  /** Prepares every demo, side by side. One that fails is marked unavailable and does not stop the others. */
  async prepare(): Promise<void> {
    await Promise.all([...this.#demos.values()].map(async (demo) => this.#prepareOne(demo)));
  }

  /** Runs a demo when the ones before it are done. */
  async run(id: string, { tell, input, onStart }: Audience): Promise<string> {
    const demo = this.#demos.get(id);
    if (!demo || this.#readiness.get(id)?.state !== 'ready') throw new Error('This demo is not ready.');
    const turn = this.#last.then(async () => {
      onStart?.();
      return demo.run(tell, input);
    });
    this.#last = turn.catch(() => undefined);
    return turn;
  }

  async #prepareOne({ id, needs, prepare }: Demo): Promise<void> {
    const missing = needs.filter((name) => (process.env[name] ?? '').trim() === '');
    if (missing.length > 0) {
      this.#readiness.set(id, { id, state: 'unavailable', reason: `Needs ${missing.join(', ')}` });
      return;
    }
    const outcome = await retried(prepare).then(
      (): Readiness => ({ id, state: 'ready' }),
      (error: unknown): Readiness => ({ id, state: 'unavailable', reason: describeError(error) }),
    );
    this.#readiness.set(id, outcome);
  }
}

/** Tries again twice: a free database that was asleep often misses the first connection. */
async function retried(prepare: () => Promise<void>): Promise<void> {
  return prepare().catch(prepare).catch(prepare);
}
