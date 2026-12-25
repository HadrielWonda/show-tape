import { CheckBlocked, describeError, expectClaim, expectRefusal } from '@showtape/harness';
import { eventually, openClient, runExperiment, target, unique } from '@showtape/experiment-support';
import { SmtpServer } from '@showtape/mocks';

const CHANNEL = 'showtape_receipts';
const RECEIPT = `${CHANNEL}:paid`;
const SMTP_PORT = 4107;
const BUYER = 'buyer@example.com';

await runExperiment('P2-notifications', 'Notifications: email over SMTP', async (experiment) => {
  const client = openClient();
  const smtp = new SmtpServer();
  await smtp.start(SMTP_PORT);
  const send = { ...target, notification: RECEIPT };

  const ready = await experiment.check(
    {
      name: 'a notification with an SMTP server, and its template, can be published',
      operations: ['notifications.create', 'notifications.createNotificationMessage'],
    },
    async () => {
      const env = {
        slug: target.env,
        emails: {
          provider: 'smtp',
          smtp: {
            host: '127.0.0.1',
            port: String(SMTP_PORT),
            sender_email: 'shop@example.com',
            auth: { user: 'mock', pass: 'mock' },
            secure: false,
          },
        },
      };
      await client.notifications.create(target.product, {
        name: 'ShowTape receipts',
        tag: CHANNEL,
        description: 'ShowTape: receipts to mock providers',
        envs: [env],
      } as never);
      await client.notifications.messages.create(target.product, {
        name: 'Paid',
        tag: RECEIPT,
        description: 'An order was paid',
        email: { subject: 'Receipt {{order}}', template: '<p>Thank you, {{buyer}}</p>' },
      });
      await eventually(async () => {
        const found: unknown = await client.notifications.messages.fetch(target.product, RECEIPT);
        return found !== null;
      });
      return 'published and fetched back';
    },
  );
  await experiment.check(
    { name: 'messages.list shows the template', operations: ['notifications.fetchNotificationMessages'] },
    async () => {
      const messages = await client.notifications.messages.list(target.product, CHANNEL);
      expectClaim(messages.length === 1, `${String(messages.length)} templates listed`);
      return '1 listed';
    },
  );

  const email = async (order: string): Promise<unknown> =>
    client.notifications.email.send({
      ...send,
      input: { recipients: [BUYER], subject: { order }, template: { buyer: 'Ada' } },
    });
  await experiment.check(
    {
      name: 'email.send reaches the configured SMTP server with sender, subject and body',
      operations: ['notifications.email'],
    },
    async () => {
      if (!ready) throw new CheckBlocked('nothing was published');
      const order = unique('order');
      const answer = await email(order);
      const [sent] = smtp.ledger.effects('email', BUYER);
      const message = JSON.stringify(sent?.detail.message);
      expectClaim(sent !== undefined, `no message arrived; the SDK answered ${JSON.stringify(answer)}`);
      const missing = [`Receipt ${order}`, 'shop@example.com', 'Thank you, Ada'].filter(
        (part) => !message.includes(part),
      );
      expectClaim(missing.length === 0, `arrived without: ${missing.join(', ')}`);
      return 'arrived with sender, subject and body';
    },
  );

  await smtp.stop();
  await experiment.check(
    { name: 'email.send reports a mail server that is down', operations: ['notifications.email'] },
    async () => {
      if (!ready) throw new CheckBlocked('nothing was published');
      return describeError(
        await expectRefusal(async () => email(unique('order')), 'an email no server took'),
      );
    },
  );
});
