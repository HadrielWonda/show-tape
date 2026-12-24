import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { FaultEngine } from '../faults/fault-engine.js';
import type { FaultRule } from '../faults/fault-rule.js';
import { CallLedger } from '../ledger/call-ledger.js';
import type { MockRequest, MockResponse, Route } from './route.js';
import { deliverWebhook } from './webhook-delivery.js';
import type { WebhookConfig } from './webhook-config.js';

const CONTROL_PREFIX = '/__';

/** What a provider is made of. */
export interface MockProvider {
  readonly routes: readonly Route[];
  readonly webhook?: WebhookConfig;
}

/** A running mock provider: its routes, plus `/__faults`, `/__ledger` and `/__reset`. */
export class MockServer {
  readonly ledger = new CallLedger();
  readonly faults = new FaultEngine();
  webhook: WebhookConfig | undefined;
  readonly #routes: readonly Route[];
  readonly #server: Server;

  constructor(provider: MockProvider) {
    this.#routes = provider.routes;
    this.webhook = provider.webhook;
    this.#server = createServer((request, response) => {
      this.#serve(request, response).catch(() => response.destroy());
    });
  }

  /** Starts listening; port 0 picks a free one. Returns the base URL. */
  async start(port = 0): Promise<string> {
    await new Promise<void>((resolve) => {
      this.#server.listen(port, '127.0.0.1', resolve);
    });
    return `http://127.0.0.1:${String((this.#server.address() as AddressInfo).port)}`;
  }

  /** Stops, dropping open connections. */
  async stop(): Promise<void> {
    this.#server.closeAllConnections();
    await new Promise((resolve) => this.#server.close(resolve));
  }

  async #serve(incoming: IncomingMessage, response: ServerResponse): Promise<void> {
    const request = await parseRequest(incoming);
    if (request.path.startsWith(CONTROL_PREFIX)) {
      respond(response, this.#control(request));
      return;
    }
    this.ledger.received(request.method, request.path, request.body);
    await this.#answer(request, response, this.faults.faultsFor(request.method, request.path));
  }

  async #answer(request: MockRequest, response: ServerResponse, faults: readonly FaultRule[]): Promise<void> {
    const wait = faults.find((fault) => fault.kind === 'delay');
    if (wait) await delay(wait.milliseconds ?? 0);
    const refusal = faults.find((fault) => fault.kind === 'status');
    if (refusal) {
      respond(response, {
        status: refusal.status ?? 503,
        body: { status: false, message: 'injected fault' },
      });
      return;
    }
    const answer = this.#dispatch(request, faults);
    if (faults.some((fault) => fault.kind === 'drop-after-commit')) {
      response.destroy();
      return;
    }
    respond(response, answer);
  }

  #dispatch(request: MockRequest, faults: readonly FaultRule[]): MockResponse {
    const route = this.#routes.find((candidate) => matches(candidate, request));
    if (!route) return { status: 404, body: { status: false, message: 'no such route' } };
    return route.handle(request, this.ledger, (event) => {
      if (this.webhook) deliverWebhook(event, { config: this.webhook, faults, ledger: this.ledger });
    });
  }

  #control(request: MockRequest): MockResponse {
    if (request.path === '/__ledger') return { status: 200, body: this.ledger.snapshot() };
    if (request.path === '/__reset') this.ledger.clear();
    const { rules = [], seed = 1 } = request.body as { rules?: FaultRule[]; seed?: number };
    this.faults.configure(rules, seed);
    return { status: 200, body: { rules: rules.length } };
  }
}

function matches(route: Route, request: MockRequest): boolean {
  if (route.method !== request.method) return false;
  return route.path.endsWith('/') ? request.path.startsWith(route.path) : request.path === route.path;
}

async function parseRequest(incoming: IncomingMessage): Promise<MockRequest> {
  const chunks: Buffer[] = [];
  for await (const chunk of incoming) chunks.push(chunk as Buffer);
  const path = (incoming.url ?? '/').replace(/\?.*$/, '');
  const body = parseBody(Buffer.concat(chunks).toString('utf8'), incoming.headers['content-type'] ?? '');
  return { method: incoming.method ?? 'GET', path, headers: incoming.headers, body };
}

/** Stripe sends forms, everyone else JSON. A body that is neither is kept as `{ raw }`. */
function parseBody(raw: string, contentType: string): Record<string, unknown> {
  if (raw === '') return {};
  if (contentType.includes('form-urlencoded')) return Object.fromEntries(new URLSearchParams(raw));
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return { raw };
  }
}

function respond(response: ServerResponse, answer: MockResponse): void {
  response.writeHead(answer.status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(answer.body));
}
