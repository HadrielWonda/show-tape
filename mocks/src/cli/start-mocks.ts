import { messaging, MockServer, paystack, SmtpServer, stripe, type MockProvider } from '../index.js';

/** Starts every mock on a fixed local port. Usage: `npm run mocks` */
const PROVIDERS: Readonly<Record<string, readonly [number, MockProvider]>> = {
  paystack: [4101, paystack()],
  stripe: [4102, stripe()],
  'email-primary': [4103, messaging('email')],
  'email-backup': [4104, messaging('email')],
  'sms-primary': [4105, messaging('sms')],
  'sms-backup': [4106, messaging('sms')],
};

const SMTP_PORT = 4107;

const servers = new Map(
  Object.entries(PROVIDERS).map(([name, [, provider]]) => [name, new MockServer(provider)]),
);
// Mail sent over SMTP shows up in email-primary's ledger.
await new SmtpServer(servers.get('email-primary')?.ledger).start(SMTP_PORT);
for (const [name, server] of servers)
  console.log(`${name.padEnd(14)} ${await server.start(PROVIDERS[name]?.[0])}`);
