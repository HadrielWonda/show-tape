import { CheckBlocked, describeError, expectClaim } from '@showtape/harness';
import { openClient, runExperiment, setup, target, unique } from '@showtape/experiment-support';
import { messaging, MockServer } from '@showtape/mocks';
import { accessTag, ensureProviderApp } from './setup/provider-app.js';
import { EMAIL_BACKUP, EMAIL_PRIMARY } from './setup/providers.js';

const FALLBACK = 'showtape_email_fallback';
const QUOTA = 'showtape_email_split';
const HEALTH = 'showtape_email_health';
const LIMIT = 'showtape_checkout_limit';
const PRIMARY_DOWN = [{ route: 'POST /send', kind: 'status', status: 503 }] as const;
const MESSAGE = { to: { type: 'string', required: true }, text: { type: 'string', required: true } };

const toBody = (input: Record<string, unknown>): Record<string, unknown> => ({
  body: { to: input.to, text: input.text },
});

await runExperiment(
  'P2-resilience',
  'Resilience: fallback, health checks, weighted quota, rate limits',
  async (experiment) => {
    const client = openClient({ redisUrl: process.env.REDIS_URL ?? '' });
    const primary = new MockServer(messaging('email'));
    const backup = new MockServer(messaging('email'));
    await primary.start(4103);
    await backup.start(4104);
    await setup(async () => {
      for (const app of [EMAIL_PRIMARY, EMAIL_BACKUP]) await ensureProviderApp(client, app);
    });
    const sentTo = (to: string): string =>
      `primary ${String(primary.ledger.effects('email', to).length)}, backup ${String(backup.ledger.effects('email', to).length)}`;
    const checkHealth = async (): Promise<string> => {
      await client.health.run({ ...target, tag: HEALTH }).catch(() => undefined);
      return (await client.health.status({ ...target, tag: HEALTH })).status;
    };

    await experiment.check(
      { name: 'a health check can be published', operations: ['resilience.define', 'resilience.create'] },
      async () => {
        const health = await client.health.define({
          tag: HEALTH,
          name: 'ShowTape primary email health',
          handler: (ctx) => {
            const ping = { body: { to: 'health@example.com', text: 'ping' } };
            ctx.probe().app(accessTag(EMAIL_PRIMARY)).action('send').input(ping);
            ctx.interval(60_000);
            ctx.env(target.env);
            return Promise.resolve();
          },
        });
        return publish(client.health, HEALTH, health);
      },
    );
    await experiment.check(
      { name: 'a fallback can be published', operations: ['resilience.define', 'resilience.create'] },
      async () => {
        const fallback = await client.fallback.define({
          tag: FALLBACK,
          name: 'ShowTape email fallback',
          input: MESSAGE,
          handler: (ctx) => {
            ctx.primary('primary').app(accessTag(EMAIL_PRIMARY)).action('send').mapInput(toBody).retries(0);
            ctx.fallback('backup').app(accessTag(EMAIL_BACKUP)).action('send').mapInput(toBody).retries(0);
            return Promise.resolve();
          },
        } as Parameters<typeof client.fallback.define>[0]);
        return publish(client.fallback, FALLBACK, fallback);
      },
    );
    for (const action of ['send', 'send_replied'])
      await experiment.check(
        {
          name: `a weighted quota can be published on an action with ${action === 'send' ? 'only a body' : 'every section and a response'}`,
          operations: ['resilience.define', 'resilience.create'],
        },
        async () => {
          const quota = await client.quota.define({
            tag: QUOTA,
            name: 'ShowTape email split',
            input: MESSAGE,
            handler: (ctx) => {
              ctx
                .provider('primary')
                .weight(75)
                .app(accessTag(EMAIL_PRIMARY))
                .action(action)
                .mapInput(toBody);
              ctx.provider('backup').weight(25).app(accessTag(EMAIL_BACKUP)).action(action).mapInput(toBody);
              return Promise.resolve();
            },
          } as Parameters<typeof client.quota.define>[0]);
          return publish(client.quota, QUOTA, quota);
        },
      );
    await experiment.check(
      { name: 'E09: the fallback uses only the primary while it works', operations: ['resilience.run'] },
      async () => {
        const to = `${unique('customer')}@example.com`;
        await client.fallback.run({ ...target, tag: FALLBACK, input: { to, text: 'Paid' } });
        expectClaim(sentTo(to) === 'primary 1, backup 0', sentTo(to));
        return sentTo(to);
      },
    );
    await experiment.check(
      {
        name: 'E09: the fallback uses the backup when the primary answers 503',
        operations: ['resilience.run'],
      },
      async () => {
        const to = `${unique('customer')}@example.com`;
        primary.faults.configure(PRIMARY_DOWN);
        const outcome = await client.fallback
          .run({ ...target, tag: FALLBACK, input: { to, text: 'Paid' } })
          .then(() => 'returned a result', describeError)
          .finally(() => {
            primary.faults.configure([]);
          });
        expectClaim(sentTo(to) === 'primary 0, backup 1', `${sentTo(to)}; ${outcome}`);
        return `${sentTo(to)}; ${outcome}`;
      },
    );
    await experiment.check(
      {
        name: 'E09: the health status follows the primary down and back up',
        operations: ['resilience.run', 'resilience.status'],
        limit: 60_000,
      },
      async () => {
        const before = await checkHealth();
        primary.faults.configure(PRIMARY_DOWN);
        const during = await checkHealth().finally(() => {
          primary.faults.configure([]);
        });
        const after = await checkHealth();
        const seen = `${before}, then ${during}, then ${after}`;
        expectClaim(before === 'healthy' && during === 'unhealthy' && after === 'healthy', seen);
        return seen;
      },
    );
    await experiment.check(
      {
        name: 'a 75/25 quota splits 60 messages roughly 45 to 15, losing none',
        operations: ['resilience.run'],
        limit: 60_000,
      },
      async () => {
        const to = `${unique('customer')}@example.com`;
        for (let batch = 0; batch < 6; batch += 1)
          await Promise.all(
            Array.from({ length: 10 }, async () =>
              client.quota.run({ ...target, tag: QUOTA, input: { to, text: 'Paid' } }),
            ),
          );
        const first = primary.ledger.effects('email', to).length;
        const second = backup.ledger.effects('email', to).length;
        // Three standard deviations of a fair 75/25 draw of 60 is about 10.
        expectClaim(first + second === 60 && Math.abs(first - 45) <= 10, sentTo(to));
        return sentTo(to);
      },
    );
    await experiment.check(
      {
        name: 'E10: a rate limit of 5 lets exactly 5 of 10 concurrent calls through',
        operations: ['resilience.run'],
      },
      async () => {
        client.rateLimit.define({
          tag: LIMIT,
          key: ['customer'],
          limit: 5,
          window: '30s',
          failurePolicy: 'fail_closed',
        });
        const values = { customer: unique('customer') };
        const attempts = await Promise.allSettled(
          Array.from({ length: 10 }, async () => client.rateLimit.run({ ...target, tag: LIMIT, values })),
        );
        const errors = attempts.filter((attempt) => attempt.status === 'rejected');
        const allowed = attempts.filter(
          (attempt) => attempt.status === 'fulfilled' && attempt.value.allowed,
        ).length;
        const seen = `${String(allowed)} allowed, ${String(errors.length)} errors${errors[0] ? `: ${describeError(errors[0].reason)}` : ''}`;
        if (/redis/i.test(seen) && allowed === 0) throw new CheckBlocked(seen);
        expectClaim(allowed === 5, seen);
        return seen;
      },
    );
  },
);

interface Store {
  readonly create: (product: string, data: never) => Promise<unknown>;
  readonly delete: (product: string, tag: string) => Promise<unknown>;
}

/** Publishes a definition in place of an older one. */
async function publish(store: Store, tag: string, definition: unknown): Promise<string> {
  await store.delete(target.product, tag).catch(() => undefined);
  await store.create(target.product, definition as never);
  return 'published';
}
