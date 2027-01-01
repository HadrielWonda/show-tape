import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { settings } from '@showtape/experiment-support';
import { CLI_FOLDER } from '@showtape/p6-work/cli-package';
import { withRetry } from '@showtape/p6-work/retry';

/** Git-ignored, and inside the repository so generated code finds the installed SDK. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const UNREACHABLE = /Unable to reach|fetch failed/;

/** What a command answered. */
export interface Answer {
  readonly isDone: boolean;
  readonly text: string;
}

/** A throwaway project folder, linked to the shared product. */
export class LinkedFolder {
  readonly path: string;

  private constructor(path: string) {
    this.path = path;
  }

  /** Makes the folder and links it with `ductape link`. */
  static async open(name: string): Promise<LinkedFolder> {
    mkdirSync(ROOT, { recursive: true });
    const folder = new LinkedFolder(mkdtempSync(join(ROOT, `${name}-`)));
    await folder.must('link', '--product', settings.product, '--env', settings.env);
    return folder;
  }

  /** Runs `ductape ...` here, again if Ductape can't be reached. Every command used is safe to repeat. */
  async run(...args: readonly string[]): Promise<Answer> {
    const attempt = async (): Promise<Answer> => {
      const answer = await this.execute(join(CLI_FOLDER, 'dist', 'index.js'), ...args);
      if (!answer.isDone && UNREACHABLE.test(answer.text)) throw new Error(answer.text);
      return answer;
    };
    return withRetry(attempt, { attempts: 5, pause: 3000, isWorthIt: () => true });
  }

  /** Runs a command that must succeed. */
  async must(...args: readonly string[]): Promise<string> {
    const answer = await this.run(...args);
    if (!answer.isDone) throw new Error(`ductape ${args.join(' ')}: ${answer.text}`);
    return answer.text;
  }

  /** Runs a command that must succeed and prints JSON. */
  async read(...args: readonly string[]): Promise<unknown> {
    return JSON.parse(await this.must(...args, '--json'));
  }

  /** Runs a JavaScript file with Node.js here. */
  async execute(script: string, ...args: readonly string[]): Promise<Answer> {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: this.path,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let text = '';
    for (const stream of [child.stdout, child.stderr])
      stream.on('data', (chunk: Buffer) => {
        text += chunk.toString('utf8');
      });
    const code = await new Promise<number | null>((resolve) => child.once('close', resolve));
    return { isDone: code === 0, text: text.trim() };
  }

  /** Writes a file, making its folder; anything but text is written as JSON. */
  write(file: string, content: unknown): void {
    const path = join(this.path, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, typeof content === 'string' ? content : JSON.stringify(content, null, 2));
  }

  /** The content of a file. */
  contentOf(file: string): string {
    return readFileSync(join(this.path, file), 'utf8');
  }

  /** Deletes the folder. */
  remove(): void {
    rmSync(this.path, { recursive: true, force: true });
  }
}

/** One line of an answer, short enough for a report. */
export function brief(text: string): string {
  return text.replaceAll(/\s+/g, ' ').slice(0, 200);
}
