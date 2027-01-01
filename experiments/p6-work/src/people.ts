import { rmSync } from 'node:fs';
import { openClient, runExperiment, settings, sleep, unique } from '@showtape/experiment-support';
import { CheckBlocked, expectClaim } from '@showtape/harness';
import { accessTag, appTag } from '@showtape/p2-commerce/provider-app';
import { PAYSTACK } from '@showtape/p2-commerce/providers';
import { CLI_VERSION } from './cli-package.js';
import { openPerson } from './person.js';
import { isUnreachable } from './retry.js';
import { createRepository, PREFIX } from './scratch-repository.js';
import type { WorkEvent, WorkItem } from './work-item.js';
import { Worker, type Answer } from './worker.js';

/**
 * P6-approvals: what only a person may do in the tracker. Run it yourself, in your own terminal:
 *
 *     npm run people -w @showtape/p6-work
 *
 * Ductape emails you one six-digit code and the terminal asks for it. The workspace's work policy is
 * changed for a few seconds and then put back. At the end, every open test item is cancelled.
 */
const INTAKE = 'https://api.ductape.app/tickets/v1/work-intake';
/** Generous, because a slow connection is not a failure of the tracker. */
const LIMIT = 180_000;
const COMPONENT = 'database:showtape_postgres';
if (!process.stdin.isTTY || !process.stderr.isTTY) {
  console.error('Run this in your own terminal: it asks for a code that Ductape emails to you.');
  process.exit(1);
}

const { product } = settings;
const folder = createRepository();
const agent = new Worker(folder, 'claude-code');
const person = await openPerson();
const label = unique(PREFIX);
const code = (answer: Answer): string => /\[([A-Z_]+)\]/.exec(answer.text)?.[1] ?? answer.text.slice(0, 160);
const before = (await person.get('/policy', {}, false).catch((error: unknown) => {
  if (!isUnreachable(error)) throw error;
  console.error('Could not reach api.ductape.app. Nothing was changed. Check your connection and try again.');
  process.exit(1);
})) as Policy;
const setPolicy = async (change: Partial<Policy>): Promise<unknown> =>
  person.send('PUT', '/policy', change, false);
const act = async (ref: string, action: string, note: string): Promise<unknown> =>
  person.send('POST', `/items/${ref}/${action}`, { note }, false);

// Writes back the value it already has, only to ask for the code before the checks start their clocks.
await setPolicy({ approvers: before.approvers });

const identity = { id: 'P6-approvals', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(identity, 'Work tracker: approvals, policy, rules and keys', async (experiment) => {
  const { agent: started } = (await agent.read(
    'session',
    'start',
    '--name',
    label,
    '--product',
    product,
  )) as {
    agent: { id: string };
  };
  const finishCritical = async (name: string): Promise<string> => {
    const { ref } = await agent.create(`${label} ${name}`, '--critical');
    await agent.must('claim', ref);
    await agent.must('done', ref, '--outcome', 'first try');
    return ref;
  };

  await experiment.check(
    { name: 'a person approves critical work, and it is recorded', operations: [], limit: LIMIT },
    async () => {
      const ref = await finishCritical('approve');
      await act(ref, 'approve', 'checked by a person');
      const { status } = await agent.show(ref);
      const events = (await agent.read('events', ref)) as WorkEvent[];
      const isRecorded = JSON.stringify(events).includes('checked by a person');
      expectClaim(status === 'done' && isRecorded, `${status}, note recorded: ${String(isRecorded)}`);
      return 'done, with the note';
    },
  );
  await experiment.check(
    { name: 'work sent back tells the agent what to change', operations: [], limit: LIMIT },
    async () => {
      const ref = await finishCritical('send back');
      await act(ref, 'request-changes', 'add an index');
      const { status } = await agent.show(ref);
      const context = await agent.must('context', ref);
      const isTold = context.includes('add an index');
      expectClaim(status !== 'done' && isTold, `${status}, told: ${String(isTold)}`);
      return `${status}, with the note`;
    },
  );
  await experiment.check(
    { name: 'policy: work on a listed component is always critical', operations: [], limit: LIMIT },
    async () => {
      await setPolicy({ critical_components: [COMPONENT] });
      const made = await agent
        .create(`${label} by policy`, '--components', COMPONENT)
        .finally(async () => setPolicy({ critical_components: before.critical_components }));
      await agent.must('claim', made.ref);
      await agent.must('done', made.ref, '--outcome', 'x');
      const { status } = await agent.show(made.ref);
      expectClaim(status === 'awaiting_approval', status);
      return status;
    },
  );
  await experiment.check(
    { name: 'policy: agents can be limited to work assigned to them', operations: [], limit: LIMIT },
    async () => {
      const { ref } = await agent.create(`${label} unassigned`);
      await setPolicy({ agents_claim_unassigned: false });
      const answer = await agent
        .run(['claim', ref])
        .finally(async () => setPolicy({ agents_claim_unassigned: before.agents_claim_unassigned }));
      expectClaim(code(answer) === 'NEEDS_ASSIGNMENT', code(answer));
      return 'NEEDS_ASSIGNMENT';
    },
  );
  await experiment.check(
    { name: 'a paused agent is refused until it is resumed', operations: [], limit: LIMIT },
    async () => {
      const { ref } = await agent.create(`${label} paused`);
      await person.send('POST', `/agents/${started.id}/pause`, { reason: 'ShowTape test' }, false);
      const paused = await agent
        .run(['claim', ref])
        .finally(async () => person.send('POST', `/agents/${started.id}/resume`, {}, false));
      await agent.run(['session', 'start', '--name', label, '--product', product]);
      const resumed = await agent.run(['claim', ref]);
      expectClaim(!paused.isDone && resumed.isDone, `paused: ${code(paused)}; resumed: ${code(resumed)}`);
      return `${code(paused)}, then allowed`;
    },
  );
  await experiment.check(
    {
      name: 'an intake key opens one item per incident, and stops when revoked',
      operations: [],
      limit: LIMIT,
    },
    async () => {
      const key = (await person.send('POST', '/intake-keys', { product, name: label }, false)) as {
        id: string;
        key: string;
      };
      const post = async (): Promise<Response> =>
        fetch(INTAKE, {
          method: 'POST',
          headers: { authorization: `Bearer ${key.key}`, 'content-type': 'application/json' },
          body: JSON.stringify({ title: `${label} incident`, dedupe_key: label }),
        });
      const answers = await Promise.all([post(), post(), post()])
        .then(async (responses) => Promise.all(responses.map(async (response) => response.text())))
        .finally(async () => person.send('DELETE', `/intake-keys/${key.id}`, {}, false));
      const refs = new Set(answers.map((text) => /W-\d+/.exec(text)?.[0] ?? 'none'));
      const { status } = await post();
      const seen = `${String(refs.size)} item for 3 calls at once; after revoking, ${String(status)}`;
      expectClaim(refs.size === 1 && !refs.has('none') && status === 401, seen);
      return seen;
    },
  );
  await experiment.check(
    { name: 'a rule opens work when an app keeps failing', operations: [], limit: 300_000 },
    async () => {
      const rule = (await person.send('POST', '/rules', ruleOnFailures(), false)) as { id: string };
      try {
        await failThreeTimes();
        const hasFired = await waitUntilFired(rule.id);
        expectClaim(hasFired, 'three failed calls, and no work opened in 3 minutes');
        return 'fired';
      } finally {
        await person.send('DELETE', `/rules/${rule.id}`, {}, false);
      }
    },
  );
  await experiment.check({ name: 'a person can cancel work', operations: [], limit: LIMIT }, async () => {
    const left = await openItems();
    for (const { ref } of left) await person.send('PATCH', `/items/${ref}`, { status: 'cancelled' }, false);
    const after = (await openItems()).length;
    expectClaim(after === 0, `${String(after)} still open`);
    return `${String(left.length)} test items cancelled`;
  });
  // Already restored after each change; this is for a check that was cut off. The answer also says who you
  // are, which is not part of the policy.
  const { approvers, allow_self_approval, critical_components, agents_claim_unassigned } = before;
  await setPolicy({ approvers, allow_self_approval, critical_components, agents_claim_unassigned });
  await agent.run(['session', 'end']);
  rmSync(folder, { recursive: true, force: true });
});

interface Policy {
  readonly approvers: string;
  readonly allow_self_approval: boolean;
  readonly critical_components: readonly string[];
  readonly agents_claim_unassigned: boolean;
}

function ruleOnFailures(): object {
  return {
    product,
    name: `${label} rule`,
    watch: { kind: 'app', tag: appTag(PAYSTACK), env: settings.env },
    threshold: { failures: 3, within_minutes: 10 },
    item: { priority: 'low', critical: false },
  };
}

/** Calls the mock Paystack while it is not running, so each call fails and the SDK logs it. */
async function failThreeTimes(): Promise<void> {
  const client = openClient();
  const call = {
    product,
    env: settings.env,
    app: accessTag(PAYSTACK),
    action: 'charge',
    input: { body: { reference: label, amount: 1000 } },
  };
  for (let count = 0; count < 3; count += 1) {
    const isRefused = await client.api.run(call).then(
      () => false,
      () => true,
    );
    if (!isRefused) throw new CheckBlocked('Stop the mocks first (npm run mocks, or the demo)');
  }
}

/** Open items this experiment made, now or in an earlier run. */
async function openItems(): Promise<WorkItem[]> {
  const query = { open: true, product, limit: 100 };
  const { items } = (await person.get('/items', query, false)) as { items: WorkItem[] };
  return items.filter((item) => item.title.startsWith(PREFIX));
}

/** Ductape checks rules every minute, so three minutes is enough to see one fire. */
async function waitUntilFired(id: string): Promise<boolean> {
  const deadline = Date.now() + 180_000;
  while (Date.now() < deadline) {
    const rules = (await person.get('/rules', { product }, false)) as { id: string; fired_count: number }[];
    if (rules.some((rule) => rule.id === id && rule.fired_count > 0)) return true;
    await sleep(10_000);
  }
  return false;
}
