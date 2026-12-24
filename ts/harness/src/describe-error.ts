import { asText } from './as-text.js';
import { redact } from './redact.js';

interface HttpFailure {
  readonly config?: { readonly method?: string; readonly url?: string };
  readonly response?: { readonly status?: number; readonly data?: unknown };
  readonly message?: string;
}

const LONGEST_DESCRIPTION = 400;

/**
 * Describes an error for a report: route, status and body for HTTP errors, the message
 * otherwise. Never includes headers or query strings, and redacts secrets.
 *
 * @param error - Anything thrown.
 * @returns One line.
 */
export function describeError(error: unknown): string {
  const failure = (error ?? {}) as HttpFailure;
  const text = failure.response === undefined ? (failure.message ?? asText(error)) : describeHttp(failure);
  return redact(text.replace(/\s+/g, ' ')).slice(0, LONGEST_DESCRIPTION);
}

function describeHttp({ config = {}, response = {} }: HttpFailure): string {
  const { method = '', url = '' } = config;
  const path = url.replace(/\?.*$/, '');
  return `${method.toUpperCase()} ${path} -> HTTP ${String(response.status)} ${asText(response.data)}`.trim();
}
