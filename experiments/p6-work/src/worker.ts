import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { settings } from '@showtape/experiment-support';
import { CLI_FOLDER } from './cli-package.js';
import { withRetry } from './retry.js';
import type { WorkItem } from './work-item.js';

/** What a CLI command answered. */
export interface Answer {
  readonly isDone: boolean;
  readonly text: string;
}

/** Someone who uses the tracker through the real CLI: an agent, or whoever is signed in. */
export class Worker {
  readonly #folder: string;
  readonly #client: string | undefined;

  /**
   * @param folder - The repository to work in. Its own folder keeps test sessions away from real ones.
   * @param client - The agent client to speak for; without one, the CLI speaks for the person signed in.
   */
  constructor(folder: string, client?: 'claude-code' | 'codex') {
    this.#folder = folder;
    this.#client = client;
  }

  /** Runs `ductape work ...`, with `input` on stdin, and returns what it answered, once it can connect. */
  async run(args: readonly string[], input = ''): Promise<Answer> {
    const attempt = async (): Promise<Answer> => {
      const answer = await this.#start(args, input);
      if (answer.text.includes('Unable to reach')) throw new Error(answer.text);
      return answer;
    };
    return withRetry(attempt, { attempts: 5, pause: 3000, isWorthIt: () => true });
  }

  async #start(args: readonly string[], input: string): Promise<Answer> {
    const speaker = this.#client === undefined ? [] : ['--client', this.#client];
    const at = args.indexOf('--');
    const words = at < 0 ? [...args, ...speaker] : [...args.slice(0, at), ...speaker, ...args.slice(at)];
    const entry = join(CLI_FOLDER, 'dist', 'index.js');
    const child = spawn(process.execPath, [entry, 'work', ...words], {
      cwd: this.#folder,
      env: environment(),
    });
    let text = '';
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk: Buffer) => {
        text += chunk.toString('utf8');
      });
    child.stdin.end(input);
    const code = await new Promise<number | null>((resolve) => child.once('close', resolve));
    return { isDone: code === 0, text: text.trim() };
  }

  /** Runs a command that must succeed. */
  async must(...args: readonly string[]): Promise<string> {
    const answer = await this.run(args);
    if (!answer.isDone) throw new Error(`ductape work ${args[0] ?? ''}: ${answer.text}`);
    return answer.text;
  }

  /** Runs a command that must succeed and prints JSON. */
  async read(...args: readonly string[]): Promise<unknown> {
    return JSON.parse(await this.must(...args, '--json'));
  }

  /** Creates an item in the shared product. */
  async create(title: string, ...options: readonly string[]): Promise<WorkItem> {
    const made = await this.read('create', '--title', title, '--product', settings.product, ...options);
    return (made as { item?: WorkItem }).item ?? (made as WorkItem);
  }

  /** Reads an item. */
  async show(ref: string): Promise<WorkItem> {
    return (await this.read('show', ref)) as WorkItem;
  }
}

/** The environment without anything that would name an agent or a session for us. */
function environment(): NodeJS.ProcessEnv {
  const kept = Object.entries(process.env).filter(([name]) => !/^(DUCTAPE_|CLAUDE)/.test(name));
  return { ...Object.fromEntries(kept), DUCTAPE_PRODUCT: settings.product };
}
