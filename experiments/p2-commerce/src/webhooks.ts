import { CheckBlocked, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, sleep, target, unique } from '@showtape/experiment-support';
import { messaging, MockServer, paystack, paystackSignature } from '@showtape/mocks';
import {
  DATABASE_TAG,
  RECORD_PAYMENT,
  recordPaymentFeature,
  SEND_RECEIPT,
  sendReceiptFeature,
} from './features/webhook-feature.js';
import { accessTag, appTag, ensureProviderApp } from './setup/provider-app.js';
import { EMAIL_PRIMARY, PAYSTACK } from './setup/providers.js';
import { PaystackReceiver } from './webhooks/paystack-receiver.js';

const DATABASE = { ...target, database: DATABASE_TAG } as const;
const WEBHOOK = 'showtape_payments';
const SAMPLE = { event: 'charge.success', data: { reference: 'order_1', amount: 1000 } };
/** Reserved for documentation, so nothing real receives the forwarded events. */
const FORWARD_TO = 'https://example.com/webhooks/paystack';
const CHARGES = 40;
/** How long a held webhook waits, which puts it behind later payments. */
const HOLD = 1000;
/** The seed only picks which of the 40 charges are hit; every run hits the same ones. */
const SEED = 6;
const TRAFFIC = [
  { route: 'POST /charge', kind: 'duplicate-webhook', percent: 20 },
  { route: 'POST /charge', kind: 'hold-webhook', percent: 10, milliseconds: HOLD },
] as const;

interface PaymentRow {
  readonly reference: string;
  readonly amount: number;
  readonly status?: string;
}

await runExperiment('E06', 'Webhooks: links, and one ledger entry per payment', async (experiment) => {
  const client = openClient();
  const app = appTag(PAYSTACK);
  const access = accessTag(PAYSTACK);
  const secret = unique('mock-secret');
  const receiver = new PaystackReceiver(secret);
  const mock = new MockServer(paystack({ url: await receiver.start(), sign: paystackSignature(secret) }));
  const baseUrl = await mock.start(4101);
  const email = new MockServer(messaging('email'));
  await email.start(4103);
  const table = unique('showtape_payments');

  const rows = async (name: string): Promise<PaymentRow[]> =>
    (await client.databases.query<PaymentRow>({ ...DATABASE, table: name, limit: 5000 })).data;
  await setup(async () => {
    await ensureProviderApp(client, PAYSTACK);
    await ensureProviderApp(client, EMAIL_PRIMARY);
    await client.databases.connect(DATABASE);
    const amount = { name: 'amount', type: 'integer', nullable: false } as const;
    const reference = { name: 'reference', type: 'varchar', length: 80, nullable: false } as const;
    const status = { name: 'status', type: 'varchar', length: 20, nullable: false } as const;
    await client.databases.createTable({
      name: table,
      columns: [{ ...reference, primaryKey: true }, amount, status],
    });
  });

  /** Charges every reference at the mock, then waits until each webhook has been delivered. */
  const charge = async (references: readonly string[]): Promise<{ deliveries: number; refused: number }> => {
    mock.ledger.clear();
    receiver.errors.length = 0;
    mock.faults.configure(TRAFFIC, SEED);
    const post = async (reference: string): Promise<void> => {
      const body = JSON.stringify({ reference, amount: 100 });
      await fetch(`${baseUrl}/charge`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body,
      });
    };
    for (const reference of references) await post(reference);
    // Done when nothing is being processed and a full hold period brought no new delivery.
    const settled = async (seen: number): Promise<number> => {
      await sleep(HOLD + 500);
      const now = mock.ledger.effects('webhook').length;
      return receiver.inFlight === 0 && now === seen ? now : settled(now);
    };
    const deliveries = await settled(0);
    const refused = mock.ledger.effects('webhook').filter((sent) => sent.detail.status !== 200).length;
    return { deliveries, refused };
  };
  const references = (): string[] => {
    const run = unique('e06');
    return Array.from({ length: CHARGES }, (_, index) => `${run}_${String(index)}`);
  };

  await experiment.check(
    {
      name: 'an app webhook and its charge.success event can be defined and read back',
      operations: ['actions.createWebhook', 'actions.createWebhookEvent', 'actions.fetchWebhookEvents'],
    },
    async () => {
      await client.webhooks.create(app, {
        name: 'Paystack payments',
        tag: WEBHOOK,
        description: 'ShowTape: mock Paystack events',
        envs: [{ slug: 'dev' }],
      });
      await client.webhooks.events.create(app, {
        tag: `${WEBHOOK}:charge_success`,
        name: 'Charge succeeded',
        description: 'A charge went through',
        selector: '$Event{event}',
        sample: SAMPLE,
      });
      const events = await client.webhooks.events.list(app, WEBHOOK);
      const seen = JSON.stringify(events.map((event) => event.tag));
      expectClaim(events.length === 1, `events: ${seen}`);
      return `events: ${seen}`;
    },
  );

  let link = '';
  await experiment.check(
    {
      name: 'generateLink gives a Ductape-hosted URL for a product environment',
      operations: ['products.generateLink'],
    },
    async () => {
      link = await client.product.apps.webhooks.generateLink({
        product: target.product,
        access_tag: access,
        webhook_tag: WEBHOOK,
        env: target.env,
        url: FORWARD_TO,
        method: 'POST' as never,
      });
      expectClaim(link.startsWith('https://'), `got ${JSON.stringify(link)}`);
      return `on ${new URL(link).host}`;
    },
  );

  await experiment.check(
    {
      name: 'enable registers the webhook and list shows it',
      operations: ['products.enable', 'actions.registerWebhooks', 'actions.fetchWebhooks'],
    },
    async () => {
      await client.product.apps.webhooks.enable({
        product: target.product,
        access_tag: access,
        webhook_tag: WEBHOOK,
        envs: [{ slug: target.env, url: FORWARD_TO, method: 'POST', auth: {} }],
      } as never);
      const listed = await client.product.apps.webhooks.list(target.product, access);
      expectClaim(
        listed.some((webhook) => JSON.stringify(webhook).includes(WEBHOOK)),
        `list has ${String(listed.length)} entries, none for ${WEBHOOK}`,
      );
      return `${String(listed.length)} listed`;
    },
  );

  await experiment.check(
    { name: 'the hosted URL accepts a delivery', operations: ['actions.triggerWebhook'] },
    async () => {
      if (!link) throw new CheckBlocked('no link was generated');
      const answer = await fetch(link, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(SAMPLE),
      });
      const seen = `HTTP ${String(answer.status)} ${(await answer.text()).slice(0, 160)}`;
      expectClaim(answer.ok, seen);
      return `${seen} (whether it is forwarded needs a public receiver)`;
    },
  );

  await experiment.check(
    {
      name: 'a feature can write to the database with ctx.database.insert',
      operations: ['features.define', 'databases.insert'],
    },
    async () => {
      await client.feature.define(recordPaymentFeature(table) as never);
      const reference = unique('row');
      await client.feature.execute({ ...target, tag: RECORD_PAYMENT, input: { reference, amount: 1 } });
      const written = (await rows(table)).filter((row) => row.reference === reference).length;
      expectClaim(written === 1, `${String(written)} rows written`);
      return 'one row written';
    },
  );

  await experiment.check(
    {
      name: "a saved database action can be created under the product's own tag",
      operations: ['databases.createAction'],
    },
    async () => {
      const tag = `${target.product}:${DATABASE_TAG}:showtape_record_payment`;
      await client.databases.action.create({
        name: 'Record payment',
        tag,
        tableName: table,
        operation: 'insert',
        description: 'ShowTape: one paid order',
        template: `INSERT INTO ${table} (reference, amount, status) VALUES ({{reference}}, {{amount}}, 'paid')`,
      } as never);
      await client.databases.action.delete(tag);
      return 'created and deleted';
    },
  );

  await experiment.check(
    {
      name: 'E06: a feature run per webhook, with the reference as idempotency_key, sends one receipt per payment',
      operations: ['features.execute', 'actions.run'],
      limit: 120_000,
    },
    async () => {
      await client.feature.define(sendReceiptFeature() as never);
      const paid = references();
      receiver.handler = async ({ data }): Promise<void> => {
        const input = { reference: data.reference, amount: data.amount };
        const options = { idempotency_key: data.reference };
        const result = await client.feature.execute({ ...target, tag: SEND_RECEIPT, input, ...options });
        if (result.error !== undefined) throw new Error(JSON.stringify(result.error));
      };
      const { deliveries, refused } = await charge(paid);
      const receipts = email.ledger.calls('/send').length;
      const seen = `${String(CHARGES)} payments, ${String(deliveries)} deliveries (${String(refused)} failed), ${String(receipts)} receipts${receiver.errors[0] ? `; first error: ${receiver.errors[0]}` : ''}`;
      expectClaim(receipts === CHARGES, seen);
      return seen;
    },
  );

  await experiment.check(
    {
      name: 'E06: a conditional update keyed by reference pays each order exactly once',
      operations: ['databases.update', 'databases.insert'],
      limit: 180_000,
    },
    async () => {
      const paid = references();
      const orders = paid.map((reference) => ({ reference, amount: 0, status: 'pending' }));
      await client.databases.insert({ ...DATABASE, table, data: orders });
      let transitions = 0;
      receiver.handler = async ({ data }): Promise<void> => {
        const changed = await client.databases.update({
          ...DATABASE,
          table,
          data: { status: 'paid', amount: data.amount },
          where: { reference: data.reference, status: 'pending' },
        });
        transitions += changed.count;
      };
      const { deliveries, refused } = await charge(paid);
      const settled = (await rows(table)).filter((row) => row.status === 'paid' && row.amount === 100).length;
      const seen = `${String(CHARGES)} payments, ${String(deliveries)} deliveries (${String(refused)} failed): ${String(settled)} orders paid, ${String(transitions)} pending-to-paid changes`;
      expectClaim(settled === CHARGES && transitions === CHARGES, seen);
      return seen;
    },
  );

  await client.databases.dropTable(table);
  await mock.stop();
  await email.stop();
  await receiver.stop();
});
