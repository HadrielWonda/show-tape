/** What goes in `ductape/*.json` for `ductape apply`: the docs' own examples, and versions that work. */

/** Copied from docs.ductape.app/cli/apply on 2027-01-01, one entry each, with ShowTape's tags. */
export const DOCUMENTED = {
  sessions: {
    tag: 'showtape_documented',
    name: 'User session',
    description: 'Standard authenticated user session',
    expiry: 604_800,
    refresh_expiry: 2_592_000,
  },
  notifications: {
    tag: 'showtape-documented',
    name: 'Transactional email',
    description: 'Email channel for order confirmations and alerts',
    envs: [{ slug: 'dev', emails: { provider: 'smtp', smtp: smtp(587) } }],
  },
  events: {
    tag: 'showtape-documented-events',
    name: 'Order events',
    description: 'All order lifecycle events',
    envs: [{ slug: 'dev', type: 'REDIS', config: { host: 'localhost', port: 6379 } }],
  },
} as const;

/** The same resources, with what the server asks for. The hosts and credentials are made up. */
export const WORKING = {
  sessions: {
    tag: 'showtape_applied',
    name: 'ShowTape applied',
    description: 'Declared in a file',
    expiry: 1,
    period: 'hours',
    selector: '$Session{customerId}',
    schema: { customerId: 'cus_1' },
  },
  notifications: {
    tag: 'showtape-applied',
    name: 'ShowTape applied',
    description: 'Declared in a file',
    envs: [{ slug: 'dev', emails: { provider: 'smtp', smtp: smtp('587') } }],
  },
  events: {
    tag: 'showtape-applied-broker',
    name: 'ShowTape applied broker',
    description: 'Declared in a file',
    envs: [{ slug: 'dev', type: 'redis', config: { host: 'localhost', port: 6379, channel: 'showtape' } }],
  },
} as const;

/** A message inside the working channel. */
export const MESSAGE = {
  tag: 'showtape-applied:paid',
  name: 'Paid',
  description: 'Paid',
  email: { subject: 'Paid', template: '<p>Thanks {{name}}</p>' },
} as const;

function smtp(port: number | string): object {
  return {
    host: 'smtp.example.com',
    port,
    sender_email: 'no-reply@example.com',
    auth: { user: 'placeholder', pass: 'placeholder' },
    secure: false,
  };
}
