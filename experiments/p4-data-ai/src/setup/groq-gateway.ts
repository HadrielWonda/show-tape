import { createServer, type Server } from 'node:http';

const GROQ = 'https://api.groq.com/openai';
const PORT = 4108;

/** Where the models registered in Ductape send their calls. */
export const GATEWAY_URL = `http://127.0.0.1:${String(PORT)}`;

/** Calls under this path always get a 503, for the fallback check. */
export const DOWN_PATH = '/down';

/**
 * Forwards OpenAI-style calls to Groq and adds the API key here. SDK 0.7.4 cannot use a stored key:
 * it sends the text `$Secret{...}` to the provider instead of the key.
 */
export async function startGroqGateway(apiKey: string): Promise<Server> {
  const server = createServer((request, response) => {
    void (async (): Promise<void> => {
      if (request.url?.startsWith(DOWN_PATH)) {
        response.writeHead(503).end();
        return;
      }
      const chunks: Buffer[] = [];
      for await (const chunk of request) chunks.push(chunk as Buffer);
      const answer = await fetch(`${GROQ}${request.url ?? ''}`, {
        method: 'POST',
        headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        body: Buffer.concat(chunks),
      });
      response.writeHead(answer.status, { 'content-type': 'application/json' });
      response.end(await answer.text());
    })().catch(() => response.writeHead(502).end());
  });
  await new Promise<void>((resolve) => {
    server.listen(PORT, '127.0.0.1', resolve);
  });
  return server;
}
