import { messaging, MockServer, paystack, stripe, type MockProvider } from '../index.js';

/** Starts every mock on a fixed local port. Usage: `npm run mocks` */
const PROVIDERS: Readonly<Record<string, readonly [number, MockProvider]>> = {
  paystack: [4101, paystack()],
  stripe: [4102, stripe()],
  'email-primary': [4103, messaging('email')],
  'email-backup': [4104, messaging('email')],
  'sms-primary': [4105, messaging('sms')],
  'sms-backup': [4106, messaging('sms')],
};

for (const [name, [port, provider]] of Object.entries(PROVIDERS)) {
  console.log(`${name.padEnd(14)} ${await new MockServer(provider).start(port)}`);
}
