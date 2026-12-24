import { timingSafeEqual } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { paystackSignature } from '@showtape/mocks';

const SIGNATURE_HEADER = 'x-paystack-signature';

/** The part of a `charge.success` event the ledger needs. */
export interface ChargeEvent {
  readonly event: string;
  readonly data: { readonly reference: string; readonly amount: number };
}

/** Processes one verified event; throwing makes the receiver answer 500, so the provider would retry. */
export type ChargeHandler = (event: ChargeEvent) => Promise<void>;

/** Our own webhook endpoint: checks the signature over the raw body, then hands the event on. */
export class PaystackReceiver {
  handler: ChargeHandler = async () => Promise.resolve();
  readonly errors: string[] = [];
  /** Requests received and not yet answered. */
  inFlight = 0;
  readonly #sign: ReturnType<typeof paystackSignature>;
  readonly #server: Server;

  constructor(secret: string) {
    this.#sign = paystackSignature(secret);
    this.#server = createServer((request, response) => {
      this.inFlight += 1;
      response.on('close', () => (this.inFlight -= 1));
      this.#serve(request, response).catch((error: unknown) => {
        this.errors.push(error instanceof Error ? error.message : String(error));
        response.writeHead(500).end();
      });
    });
  }

  /** Listens on a free local port and returns the endpoint's URL. */
  async start(): Promise<string> {
    await new Promise<void>((resolve) => {
      this.#server.listen(0, '127.0.0.1', resolve);
    });
    return `http://127.0.0.1:${String((this.#server.address() as AddressInfo).port)}/webhooks/paystack`;
  }

  /** Stops, dropping open connections. */
  async stop(): Promise<void> {
    this.#server.closeAllConnections();
    await new Promise((resolve) => this.#server.close(resolve));
  }

  async #serve(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const rawBody = Buffer.concat(chunks).toString('utf8');
    if (!this.#isSigned(rawBody, request.headers[SIGNATURE_HEADER])) {
      response.writeHead(401).end();
      return;
    }
    await this.handler(JSON.parse(rawBody) as ChargeEvent);
    response.writeHead(200).end();
  }

  #isSigned(rawBody: string, received: string | string[] | undefined): boolean {
    const expected = Buffer.from(this.#sign(rawBody)[SIGNATURE_HEADER] ?? '');
    const actual = Buffer.from(typeof received === 'string' ? received : '');
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  }
}
