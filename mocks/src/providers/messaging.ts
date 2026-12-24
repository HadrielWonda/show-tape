import { randomUUID } from 'node:crypto';
import type { MockProvider } from '../server/mock-server.js';
import type { MockResponse } from '../server/route.js';

/**
 * A mock message provider: `POST /send` records one message. Run two of them to test fallback.
 *
 * @param channel - `email` or `sms`; the side effect is recorded under this name.
 */
export function messaging(channel: 'email' | 'sms'): MockProvider {
  return {
    routes: [
      {
        method: 'POST',
        path: '/send',
        handle: (request, ledger): MockResponse => {
          const { to, text } = request.body;
          if (typeof to !== 'string' || to === '')
            return { status: 422, body: { error: '`to` is required' } };
          ledger.happened(channel, to, { text });
          return { status: 202, body: { id: randomUUID(), status: 'queued' } };
        },
      },
    ],
  };
}
