/** A request a mock received. */
export interface ReceivedCall {
  readonly at: number;
  readonly method: string;
  readonly path: string;
  readonly body: unknown;
}

/** Something that really happened at the provider: a charge, a refund, a message, a webhook delivery. */
export interface SideEffect {
  readonly at: number;
  readonly kind: string;
  readonly reference: string;
  readonly detail: Readonly<Record<string, unknown>>;
}

/** The truth graders count from: what reached the provider, whatever Ductape reports. */
export class CallLedger {
  #calls: ReceivedCall[] = [];
  #effects: SideEffect[] = [];

  /** Notes a request. */
  received(method: string, path: string, body: unknown): void {
    this.#calls.push({ at: Date.now(), method, path, body });
  }

  /** Notes a side effect. */
  happened(kind: string, reference: string, detail: Readonly<Record<string, unknown>> = {}): void {
    this.#effects.push({ at: Date.now(), kind, reference, detail });
  }

  /** Requests whose path starts with a prefix. */
  calls(pathPrefix = ''): readonly ReceivedCall[] {
    return this.#calls.filter((call) => call.path.startsWith(pathPrefix));
  }

  /** Side effects of one kind, optionally for one reference. */
  effects(kind: string, reference?: string): readonly SideEffect[] {
    return this.#effects.filter(
      (effect) => effect.kind === kind && (reference ?? effect.reference) === effect.reference,
    );
  }

  /** Everything, for the control endpoint. */
  snapshot(): { calls: readonly ReceivedCall[]; effects: readonly SideEffect[] } {
    return { calls: [...this.#calls], effects: [...this.#effects] };
  }

  /** Forgets everything. */
  clear(): void {
    this.#calls = [];
    this.#effects = [];
  }
}
