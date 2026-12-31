import { openClient } from '@showtape/experiment-support';
import { messaging, MockServer, paystack, paystackSignature } from '@showtape/mocks';
import { ensureProviderApp } from '@showtape/p2-commerce/provider-app';
import { EMAIL_BACKUP, EMAIL_PRIMARY } from '@showtape/p2-commerce/providers';
import type { Client } from '@showtape/platform';

/** Everything the demos share: Ductape clients, and stand-ins for the outside providers. */
export interface Stage {
  readonly client: Client;
  /** A client of its own, because monitor() must be a client's first call (ductape-emails#38). */
  readonly jobs: Client;
  readonly payments: MockServer;
  readonly email: MockServer;
  readonly backupEmail: MockServer;
  /** Settles when both email providers are registered as Ductape apps. */
  readonly emailApps: Promise<unknown>;
}

/** Starts the stand-in providers on the ports their Ductape apps point at, and opens the clients. */
export async function openStage(shopUrl: string): Promise<Stage> {
  const sign = paystackSignature(process.env.PAYSTACK_SECRET_KEY ?? '');
  const payments = new MockServer(paystack({ url: `${shopUrl}/api/webhooks/paystack`, sign }));
  const email = new MockServer(messaging('email'));
  const backupEmail = new MockServer(messaging('email'));
  await payments.start(4101);
  await email.start(4103);
  await backupEmail.start(4104);
  const redisUrl = process.env.REDIS_URL ?? '';
  const jobs = openClient({ redisUrl });
  await jobs.monitor();
  const client = openClient({ redisUrl });
  const emailApps = Promise.all(
    [EMAIL_PRIMARY, EMAIL_BACKUP].map(async (app) => ensureProviderApp(client, app)),
  );
  // Whoever awaits it reports the failure; this only keeps it from counting as unhandled before that.
  emailApps.catch(() => undefined);
  return { client, jobs, payments, email, backupEmail, emailApps };
}
