import { describeError } from '@showtape/harness';
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { Programme } from './programme.js';

const LONGEST_INPUT = 2000;

/**
 * Serves the demos to the website, on this computer only.
 *
 * - `GET /demos`: which are ready.
 * - `POST /demos/<id>`: runs one. The body is the audience's input as plain text. The answer is one JSON
 *   object per line: `{ step }` as things happen, then `{ outcome }` or `{ failure }`.
 */
export async function serveDemos(programme: Programme, port: number): Promise<void> {
  const server = createServer((request, response) => {
    answer(programme, request, response).catch(() => response.destroy());
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject).listen(port, '127.0.0.1', resolve);
  });
}

async function answer(
  programme: Programme,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method === 'GET') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(programme.readiness()));
    return;
  }
  await stream(programme, request, response);
}

async function stream(
  programme: Programme,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const id = (request.url ?? '').replace('/demos/', '');
  const input = await readText(request);
  const { line, restart } = lineWriter(response);
  const tell = (step: string): void => {
    line({ step });
  };
  await programme
    .run(id, { input, tell, onStart: restart })
    .then((outcome) => ({ outcome }))
    .catch((error: unknown) => ({ failure: describeError(error) }))
    .then(line);
  response.end();
}

/** Starts the answer. `line` writes one event with the time since `restart` was last called. */
function lineWriter(response: ServerResponse): { line: (event: object) => void; restart: () => void } {
  let started = Date.now();
  response.writeHead(200, { 'content-type': 'application/x-ndjson' });
  return {
    line: (event): void => {
      response.write(`${JSON.stringify({ ...event, at: Date.now() - started })}\n`);
    },
    restart: (): void => {
      started = Date.now();
    },
  };
}

async function readText(request: IncomingMessage): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString('utf8').slice(0, LONGEST_INPUT);
}
