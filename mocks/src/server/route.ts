import type { CallLedger } from '../ledger/call-ledger.js';

/** A parsed request, as a provider's handler sees it. */
export interface MockRequest {
  readonly method: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: Readonly<Record<string, unknown>>;
}

/** What a handler answers. */
export interface MockResponse {
  readonly status: number;
  readonly body: unknown;
}

/** Sends a webhook after the response, subject to the request's webhook faults. */
export type WebhookSender = (event: Readonly<Record<string, unknown>>) => void;

/** One provider endpoint: `path` matches exactly, or as a prefix when it ends with `/`. */
export interface Route {
  readonly method: string;
  readonly path: string;
  readonly handle: (request: MockRequest, ledger: CallLedger, sendWebhook: WebhookSender) => MockResponse;
}
