import { expectClaim } from '@showtape/harness';
import {
  eventually,
  openClient,
  runExperiment,
  setup,
  sleep,
  target,
  unique,
} from '@showtape/experiment-support';
import { messaging, MockServer } from '@showtape/mocks';
import { accessTag, ensureProviderApp } from '@showtape/p2-commerce/provider-app';
import { EMAIL_PRIMARY } from '@showtape/p2-commerce/providers';

interface JobOptions {
  readonly retries?: number;
  readonly schedule?: { start_at?: number; every?: number; limit?: number };
}

/** Whether a wait is the one expected, allowing for the time a worker takes to pick a job up. */
function isAbout(wait: number, expected: number): boolean {
  return wait > expected * 0.8 && wait < expected + 3500;
}

await runExperiment('E11', 'Jobs: retries with backoff, schedules, two workers', async (experiment) => {
  const redisUrl = process.env.REDIS_URL ?? '';
  const mock = new MockServer(messaging('email'));
  await mock.start(4103);
  const client = openClient({ redisUrl });
  const second = openClient({ redisUrl });
  // monitor() must be each client's first call (ductape-emails#38).
  await setup(async () => {
    await client.monitor();
    await second.monitor();
    await ensureProviderApp(client, EMAIL_PRIMARY);
  });

  // `send_replied`, because an app's first action can never be dispatched (see the last check).
  const sent = (reference: string): number =>
    mock.ledger.effects('email').filter((effect) => effect.detail.text === reference).length;
  const requests = (reference: string): number[] =>
    mock.ledger
      .calls('/send')
      .filter((call) => (call.body as { text?: string }).text === reference)
      .map((call) => call.at);
  const dispatch = async (reference: string, options: JobOptions = {}): Promise<string> => {
    const input = { body: { to: 'buyer@example.com', text: reference } };
    const job = { ...target, app: accessTag(EMAIL_PRIMARY), action: 'send_replied', input, ...options };
    return (await client.api.dispatch(job)).job_id;
  };

  await experiment.check(
    {
      name: 'a dispatched action runs once and its job ends as completed',
      operations: ['actions.dispatch', 'jobs.get'],
      limit: 45_000,
    },
    async () => {
      const reference = unique('job');
      const id = await dispatch(reference);
      await eventually(async () => Promise.resolve(sent(reference) > 0));
      await sleep(2000);
      const { status } = await client.jobs.get(id);
      const seen = `${String(sent(reference))} email, status ${status}`;
      expectClaim(sent(reference) === 1 && (status as string) === 'completed', seen);
      return seen;
    },
  );
  await experiment.check(
    {
      name: 'E11: a job with retries: 3 survives two 503s, waiting about 1 s and then 2 s',
      operations: ['actions.dispatch', 'jobs.getHistory'],
      limit: 45_000,
    },
    async () => {
      const reference = unique('job');
      mock.faults.configure([{ route: 'POST /send', kind: 'status', status: 503, times: 2 }]);
      const id = await dispatch(reference, { retries: 3 });
      await eventually(async () => Promise.resolve(sent(reference) > 0), 20_000).catch(() => undefined);
      mock.faults.configure([]);
      const times = requests(reference);
      const gaps = times.slice(1).map((at, index) => at - (times[index] ?? at));
      const { status } = await client.jobs.get(id);
      const seen = `${String(times.length)} requests, gaps [${gaps.join()}] ms, status ${status}`;
      const [first = 0, next = 0] = gaps;
      expectClaim(times.length === 3 && isAbout(first, 1000) && isAbout(next, 2000), seen);
      return seen;
    },
  );
  await experiment.check(
    {
      name: 'ten jobs and two workers make ten emails',
      operations: ['actions.dispatch', 'jobs.getStats'],
      limit: 60_000,
    },
    async () => {
      const references = Array.from({ length: 10 }, () => unique('job'));
      for (const reference of references) await dispatch(reference);
      await eventually(
        async () => Promise.resolve(references.every((reference) => sent(reference) > 0)),
        30_000,
      );
      await sleep(2000);
      const total = references.reduce((sum, reference) => sum + sent(reference), 0);
      expectClaim(total === 10, `${String(total)} emails`);
      return '10 emails';
    },
  );
  await experiment.check(
    { name: 'start_at delays a job by the time asked', operations: ['actions.dispatch'], limit: 45_000 },
    async () => {
      const reference = unique('job');
      const start = Date.now() + 5000;
      await dispatch(reference, { schedule: { start_at: start } });
      await eventually(async () => Promise.resolve(sent(reference) > 0));
      const late = (requests(reference)[0] ?? 0) - start;
      expectClaim(late > -200 && late < 5000, `${String(late)} ms after the time asked`);
      return `${String(late)} ms after the time asked`;
    },
  );
  await experiment.check(
    {
      name: 'every: 2000 with limit: 3 runs exactly three times',
      operations: ['actions.dispatch'],
      limit: 45_000,
    },
    async () => {
      const reference = unique('job');
      await dispatch(reference, { schedule: { every: 2000, limit: 3 } });
      await sleep(14_000);
      expectClaim(sent(reference) === 3, `${String(sent(reference))} runs in 14 s`);
      return '3 runs in 14 s';
    },
  );
  await experiment.check(
    { name: 'a cancelled job never runs', operations: ['jobs.cancel'], limit: 45_000 },
    async () => {
      const reference = unique('job');
      const id = await dispatch(reference, { schedule: { start_at: Date.now() + 5000 } });
      const { status } = await client.jobs.cancel(id);
      await sleep(8000);
      const seen = `status ${status}, ${String(sent(reference))} emails`;
      expectClaim(sent(reference) === 0, seen);
      return seen;
    },
  );
  await experiment.check(
    {
      name: "an app's first action can be dispatched, and an unknown one is refused",
      operations: ['actions.dispatch'],
    },
    async () => {
      const outcome = async (action: string): Promise<string> => {
        const input = { body: { to: 'buyer@example.com', text: 'x' } };
        const job = { ...target, app: accessTag(EMAIL_PRIMARY), action, input };
        return client.api.dispatch(job).then(
          () => 'accepted',
          () => 'refused',
        );
      };
      const [first, unknown] = [await outcome('send'), await outcome('no_such_action')];
      expectClaim(first === 'accepted' && unknown === 'refused', `first: ${first}; unknown: ${unknown}`);
      return 'accepted, and refused';
    },
  );
});
