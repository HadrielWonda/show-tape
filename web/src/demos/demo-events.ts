/** One line of a running demo: something happened, it ended well, or it did not. */
export interface DemoEvent {
  /** Milliseconds since the demo started. */
  readonly at: number;
  readonly step?: string;
  readonly outcome?: string;
  readonly failure?: string;
}

/** Splits a stream that arrives in pieces into events; a line can be cut anywhere. */
export class DemoEventReader {
  #rest = '';

  /** The events completed by this piece. */
  read(piece: string): readonly DemoEvent[] {
    const lines = (this.#rest + piece).split('\n');
    this.#rest = lines.pop() ?? '';
    return lines.filter((line) => line !== '').map((line) => JSON.parse(line) as DemoEvent);
  }
}
