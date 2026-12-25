import { expectClaim } from '@showtape/harness';
import { eventually, openClient, runExperiment, sleep, target, unique } from '@showtape/experiment-support';

const BROKER = 'showtape_rabbitmq';
const TOPIC = 'showtape_order_paid';
const FAILING_TOPIC = 'showtape_order_poison';
const event = `${BROKER}:${TOPIC}`;
const failingEvent = `${BROKER}:${FAILING_TOPIC}`;

interface OrderMessage {
  readonly order?: string;
  readonly number?: number;
}

await runExperiment(
  'P3-events',
  'Events: delivery, order, idempotency and failing consumers',
  async (experiment) => {
    const client = openClient({ redisUrl: process.env.REDIS_URL ?? '' });
    const received: OrderMessage[] = [];
    const attempts: string[] = [];
    const count = (order: string): number => received.filter((message) => message.order === order).length;

    const ready = await experiment.check(
      {
        name: 'topics can be created and consumed',
        operations: ['events.createTopic', 'events.consume'],
        limit: 60_000,
      },
      async () => {
        const broker = await client.events.fetch(target.product, BROKER);
        for (const tag of [TOPIC, FAILING_TOPIC])
          if (!broker.topics.some((topic) => topic.tag === tag))
            await client.events.topics.create(target.product, {
              name: tag,
              tag: `${BROKER}:${tag}`,
              description: 'ShowTape: P3-events',
              sample: { order: 'order_1', number: 1 },
              idempotent: true,
            });
        // One after the other: overlapping connects race in the SDK (ductape-emails#42).
        await client.events.consume({
          ...target,
          event,
          callback: async (message) => {
            received.push(message);
            return Promise.resolve();
          },
        });
        await client.events.consume({
          ...target,
          event: failingEvent,
          callback: async (message) => {
            const { order = '' } = message as OrderMessage;
            attempts.push(order);
            if (attempts.filter((seen) => seen === order).length < 3)
              return Promise.reject(new Error('not yet'));
            return Promise.resolve();
          },
        });
        return '2 topics';
      },
    );
    if (!ready) return;

    await experiment.check(
      { name: 'twenty messages arrive once each, in order', operations: ['events.produce'], limit: 60_000 },
      async () => {
        const order = unique('order');
        for (let number = 0; number < 20; number += 1)
          await client.events.produce({ ...target, event, message: { order, number } });
        await eventually(async () => Promise.resolve(count(order) >= 20)).catch(() => undefined);
        await sleep(1000);
        const numbers = received
          .filter((message) => message.order === order)
          .map((message) => message.number);
        const expected = Array.from({ length: 20 }, (_, index) => index).join();
        expectClaim(numbers.join() === expected, `received ${numbers.join()}`);
        return '20 of 20, in order';
      },
    );
    await experiment.check(
      {
        name: 'publishIdempotent delivers one message for five calls with the same key',
        operations: ['events.publishIdempotent', 'events.checkIdempotency'],
        limit: 60_000,
      },
      async () => {
        const order = unique('order');
        const publish = async (): Promise<unknown> =>
          client.events.publishIdempotent({
            ...target,
            event,
            message: { order, number: 1 },
            idempotencyKey: order,
          });
        for (let call = 0; call < 5; call += 1) await publish();
        await eventually(async () => Promise.resolve(count(order) > 0));
        await sleep(2000);
        const { exists } = await client.events.checkIdempotency({ ...target, idempotencyKey: order });
        const seen = `${String(count(order))} delivered, key known: ${String(exists)}`;
        expectClaim(count(order) === 1 && exists, seen);
        return seen;
      },
    );
    await experiment.check(
      {
        name: 'publishIdempotent delivers one message for five calls at the same time',
        operations: ['events.publishIdempotent'],
        limit: 60_000,
      },
      async () => {
        const order = unique('order');
        const calls = Array.from({ length: 5 }, async () =>
          client.events.publishIdempotent({
            ...target,
            event,
            message: { order, number: 1 },
            idempotencyKey: order,
          }),
        );
        const refused = (await Promise.allSettled(calls)).filter((call) => call.status === 'rejected').length;
        await eventually(async () => Promise.resolve(count(order) > 0));
        await sleep(2000);
        const seen = `${String(count(order))} delivered, ${String(refused)} calls refused`;
        expectClaim(count(order) === 1, seen);
        return seen;
      },
    );
    await experiment.check(
      {
        name: 'a message whose consumer fails twice is delivered again',
        operations: ['events.consume'],
        limit: 60_000,
      },
      async () => {
        const order = unique('order');
        await client.events.produce({ ...target, event: failingEvent, message: { order, number: 1 } });
        const tries = (): number => attempts.filter((seen) => seen === order).length;
        await eventually(async () => Promise.resolve(tries() >= 3)).catch(() => undefined);
        expectClaim(tries() === 3, `${String(tries())} attempts in 15 s`);
        return '3 attempts, then accepted';
      },
    );
    await experiment.check(
      { name: 'the event history lists what was produced', operations: ['events.getEvents'], limit: 30_000 },
      async () => {
        const history = await client.events.getEvents({ ...target, brokerTag: BROKER });
        const { total } = history as unknown as { total?: number };
        expectClaim((total ?? 0) > 0, JSON.stringify(history).slice(0, 200));
        return `${String(total)} events`;
      },
    );
  },
);
