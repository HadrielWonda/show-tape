import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CLI_FOLDER } from '@showtape/p6-work/cli-package';
import type { Piece } from './sample-pieces.js';

/** Git-ignored, and inside the repository so React and TypeScript are found without installing them again. */
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');

/** What `ductape ui` answered. */
export interface Answer {
  readonly isDone: boolean;
  readonly text: string;
}

/** A throwaway application, with its own package.json and git history. */
export class Project {
  readonly folder: string;

  constructor(name: string, dependencies: Readonly<Record<string, string>> = {}) {
    mkdirSync(ROOT, { recursive: true });
    this.folder = mkdtempSync(join(ROOT, `${name}-`));
    this.write('package.json', JSON.stringify({ name, version: '1.0.0', type: 'module', dependencies }));
    this.git('init', '--quiet');
  }

  /** Runs `ductape ui ...` here. */
  async run(...args: readonly string[]): Promise<Answer> {
    const entry = join(CLI_FOLDER, 'dist', 'index.js');
    const child = spawn(process.execPath, [entry, 'ui', ...args], {
      cwd: this.folder,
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

  /** Runs a command that must succeed. */
  async must(...args: readonly string[]): Promise<string> {
    const answer = await this.run(...args);
    if (!answer.isDone) throw new Error(`ductape ui ${args.join(' ')}: ${answer.text}`);
    return answer.text;
  }

  /** Puts a piece's source where its author would write it. */
  author(name: string, piece: Piece): void {
    rmSync(join(this.folder, 'ductape', 'ui', name), { recursive: true, force: true });
    for (const [file, content] of Object.entries(piece)) this.write(`ductape/ui/${name}/${file}`, content);
  }

  /** Writes a file, making its folder. */
  write(file: string, content: string): void {
    const path = join(this.folder, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content);
  }

  /** Reads a file. */
  read(file: string): string {
    return readFileSync(join(this.folder, file), 'utf8');
  }

  /** Runs git here with an identity of its own, and with Windows' default line-ending setting. */
  git(...args: readonly string[]): void {
    const settings = ['user.name=ShowTape', 'user.email=showtape@example.com', 'core.autocrlf=true'];
    const options = settings.flatMap((setting) => ['-c', setting]);
    execFileSync('git', [...options, ...args], { cwd: this.folder, stdio: 'ignore' });
  }

  /** Deletes the folder. */
  remove(): void {
    rmSync(this.folder, { recursive: true, force: true });
  }
}
