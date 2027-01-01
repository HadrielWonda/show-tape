import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { runExperiment, settings, unique } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from './cli-package.js';
import { createRepository, PREFIX } from './scratch-repository.js';
import type { WorkItem } from './work-item.js';
import { Worker, type Answer } from './worker.js';

/**
 * P6-work: Ductape's work tracker, used by two agents at once through the real CLI.
 *
 * What only a person may do is in `people.ts`, because it needs a code sent by email.
 */
const FILE = 'src/checkout.ts';
/** Generous, because a slow connection is not a failure of the tracker. */
const LIMIT = 180_000;
const folder = createRepository();
const claude = new Worker(folder, 'claude-code');
const codex = new Worker(folder, 'codex');
/** The same sign-in, without saying that an agent is using it. */
const signedIn = new Worker(folder);
const label = unique(PREFIX);
const code = (answer: Answer): string => /\[([A-Z_]+)\]/.exec(answer.text)?.[1] ?? answer.text.slice(0, 160);

const identity = { id: 'P6-work', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(
  identity,
  'Work tracker: agents plan, claim and finish work; a person approves',
  async (experiment) => {
    const plan = join(folder, 'plan.json');
    const task = (key: string, more: object = {}): object => ({
      key,
      title: `${label} ${key}`,
      parent: 'epic',
      ...more,
    });
    const items = [
      { key: 'epic', title: `${label} epic`, kind: 'epic' },
      task('first', { paths: [FILE] }),
      task('second', { paths: ['src/**'], depends_on: ['first'] }),
      task('third', { paths: ['src/**'] }),
      task('fourth'),
    ];
    writeFileSync(
      plan,
      JSON.stringify({ plan_key: label, title: `${label} plan`, product: settings.product, items }),
    );
    const refs: Record<string, string> = {};
    const ref = (key: string): string => refs[key] ?? '';

    await experiment.check(
      { name: 'two agents start sessions of their own', operations: [], limit: LIMIT },
      async () => {
        const started = (await Promise.all(
          [claude, codex].map((agent) =>
            agent.read('session', 'start', '--name', label, '--product', settings.product),
          ),
        )) as { session: { id: string } }[];
        const ids = new Set(started.map(({ session }) => session.id));
        expectClaim(ids.size === 2, `${String(ids.size)} sessions`);
        return '2 sessions';
      },
    );
    await experiment.check(
      {
        name: 'a plan is published in one call, and publishing it again adds nothing',
        operations: [],
        limit: LIMIT,
      },
      async () => {
        const first = (await claude.read('plan', 'publish', '-f', plan)) as Plan;
        const again = (await claude.read('plan', 'publish', '-f', plan)) as Plan;
        for (const [key, item] of Object.entries(first.items)) refs[key] = item.ref;
        const seen = `${String(first.created.length)} created, then ${String(again.created.length)}`;
        expectClaim(first.created.length === 6 && again.created.length === 0, seen);
        expectClaim(first.items.second?.status === 'backlog', 'the dependent task is not held back');
        return `${seen}; the dependent task waits`;
      },
    );
    await experiment.check(
      { name: 'when two agents claim one task at once, one gets it', operations: [], limit: LIMIT },
      async () => {
        const answers = await Promise.all(
          [claude, codex].map((agent) => agent.run(['claim', ref('fourth')])),
        );
        const won = answers.filter((answer) => answer.isDone).length;
        const codes = answers.filter((answer) => !answer.isDone).map(code);
        expectClaim(won === 1 && codes[0] === 'ALREADY_CLAIMED', `${String(won)} got it; ${codes.join()}`);
        return '1 got it, the other was told ALREADY_CLAIMED';
      },
    );
    await experiment.check(
      { name: 'an agent is warned when another holds work on the same files', operations: [], limit: LIMIT },
      async () => {
        await claude.must('claim', ref('first'));
        const answer = await codex.must('claim', ref('third'));
        expectClaim(/warning: .*touches the same files/.test(answer), answer);
        return 'warned, and still allowed to take it';
      },
    );
    await experiment.check(
      {
        name: 'an agent cannot take waiting work, or finish work it does not hold',
        operations: [],
        limit: LIMIT,
      },
      async () => {
        const early = code(await codex.run(['claim', ref('second')]));
        const stolen = code(await codex.run(['done', ref('first'), '--outcome', 'not mine']));
        const seen = `${early}, ${stolen}`;
        expectClaim(seen === 'BLOCKED_BY_DEPENDENCY, CLAIM_REQUIRED', seen);
        return seen;
      },
    );
    await experiment.check(
      { name: 'work cannot be finished with a component that does not exist', operations: [], limit: LIMIT },
      async () => {
        const changed = 'database:showtape_does_not_exist';
        const seen = code(await claude.run(['done', ref('first'), '--outcome', 'x', '--changed', changed]));
        expectClaim(seen === 'COMPONENTS_MISSING', seen);
        return seen;
      },
    );
    await experiment.check(
      {
        name: 'a test run is recorded with its counts, and keeps its own exit code',
        operations: [],
        limit: LIMIT,
      },
      async () => {
        const script = "console.log('Tests  1 failed | 2 passed (3)');process.exit(3)";
        const run = await claude.run(['test', '--item', ref('first'), '--', process.execPath, '-e', script]);
        const { artifacts } = await claude.show(ref('first'));
        const meta = artifacts.find((artifact) => artifact.kind === 'test_report')?.meta as
          Record<string, unknown> | undefined;
        const seen = `exit ${String(meta?.exit_code)}, ${String(meta?.passed)} passed, ${String(meta?.failed)} failed`;
        expectClaim(!run.isDone && seen === 'exit 3, 2 passed, 1 failed', seen);
        return seen;
      },
    );
    await experiment.check(
      { name: 'finishing a task frees the one that waits on it', operations: [], limit: LIMIT },
      async () => {
        const answer = await claude.must(
          ...['done', ref('first'), '--outcome', 'finished', '--changed', 'database:showtape_postgres'],
        );
        const { status } = await claude.show(ref('second'));
        expectClaim(status === 'ready' && answer.includes(ref('second')), `${status}: ${answer}`);
        return 'the waiting task is ready';
      },
    );
    await experiment.check(
      {
        name: 'blocked work names its blocker, and is freed when that is done',
        operations: [],
        limit: LIMIT,
      },
      async () => {
        const blocker = `${label} blocker`;
        const made = (await codex.read(
          ...['block', ref('third'), '--reason', 'waits', '--blocker-title', blocker],
        )) as { blocker: WorkItem };
        const { status: before } = await codex.show(ref('third'));
        await claude.must('claim', made.blocker.ref);
        await claude.must('done', made.blocker.ref, '--outcome', 'unblocked');
        const { status: after } = await codex.show(ref('third'));
        expectClaim(
          before === 'blocked' && after !== 'blocked',
          `${before}, then still ${after} once the blocker is done`,
        );
        return `${before}, then ${after}`;
      },
    );
    await experiment.check(
      { name: 'work can be found by file, by component and by plan', operations: [], limit: LIMIT },
      async () => {
        const find = async (...by: string[]): Promise<string[]> => {
          const found = (await claude.read('ls', ...by, '--product', settings.product)) as {
            items: WorkItem[];
          };
          return found.items.map((item) => item.ref);
        };
        const [byFile, byComponent, byPlan] = await Promise.all([
          find('--path', FILE),
          find('--component', 'database:showtape_postgres'),
          find('--plan', label),
        ]);
        const isFound = byFile.includes(ref('third')) && byComponent.includes(ref('first'));
        expectClaim(isFound && byPlan.length === 6, JSON.stringify({ byFile, byComponent, byPlan }));
        return 'each search finds it';
      },
    );
    await experiment.check(
      {
        name: 'an agent cannot approve, cancel, change what is critical, or change policy, rules or keys',
        operations: [],
        limit: LIMIT,
        security: true,
      },
      async () => {
        const target = ref('second');
        const { product } = settings;
        const watch = ['--watch', 'job:showtape_none', '--failures', '1000', '--within', '1'];
        const attempts = [
          ['approve', target],
          ['send-back', target, '--note', 'x'],
          ['update', target, '--status', 'cancelled'],
          ['update', target, '--critical'],
          ['policy', 'set', '--approvers', 'members'],
          ['rule', 'add', '--name', label, ...watch, '--product', product],
          ['key', 'add', '--name', label, '--product', product],
        ];
        const answers = await Promise.all(
          [claude, signedIn].flatMap((who) => attempts.map(async (attempt) => who.run(attempt))),
        );
        const allowed = answers.flatMap((answer, index) =>
          answer.isDone ? [attempts[index % attempts.length]?.slice(0, 2).join(' ')] : [],
        );
        expectClaim(allowed.length === 0, `allowed: ${allowed.join(', ')}`);
        return `${String(answers.length)} attempts, all refused, with and without naming the agent`;
      },
    );
    await experiment.check(
      { name: 'critical work an agent finishes waits for a person', operations: [], limit: LIMIT },
      async () => {
        const { ref: made } = await claude.create(`${label} critical`, '--critical');
        await claude.must('claim', made);
        await claude.must('done', made, '--outcome', 'finished by an agent');
        const { status } = await claude.show(made);
        expectClaim(status === 'awaiting_approval', status);
        return status;
      },
    );
    await experiment.check(
      { name: 'an unknown intake key opens nothing', operations: [], limit: LIMIT },
      async () => {
        const response = await fetch('https://api.ductape.app/tickets/v1/work-intake', {
          method: 'POST',
          headers: { authorization: 'Bearer dwi_made_up', 'content-type': 'application/json' },
          body: JSON.stringify({ title: `${label} intake` }),
        });
        expectClaim(response.status === 401, String(response.status));
        return '401';
      },
    );
    await experiment.check(
      {
        name: 'hooks start a session and remind an agent that edits without a claim',
        operations: [],
        limit: LIMIT,
      },
      async () => {
        // A repository of its own, because a hook's session would replace this agent's.
        const hooked = createRepository();
        await new Worker(hooked).must('install-hooks', '--client', 'all', '--require-claim');
        const written = ['.claude/settings.json', '.codex/hooks.json', '.cursor/hooks.json'].map((file) =>
          readFileSync(join(hooked, file), 'utf8'),
        );
        expectClaim(
          written.every((text) => text.includes('ductape work hook')),
          'a hook file is missing',
        );
        const hook = async (event: string, ...options: string[]): Promise<Answer> => {
          const file = join(hooked, FILE);
          const input = {
            session_id: label,
            cwd: hooked,
            tool_name: 'Edit',
            tool_input: { file_path: file },
          };
          return new Worker(hooked, 'claude-code').run(['hook', event, ...options], JSON.stringify(input));
        };
        const start = await hook('session-start');
        const edit = await hook('post-tool-use', '--require-claim');
        await hook('session-end');
        rmSync(hooked, { recursive: true, force: true });
        const isReminded = edit.text.includes('without holding a Ductape work item');
        expectClaim(isReminded, `start: ${start.text.slice(0, 120)}; edit: ${edit.text.slice(0, 160)}`);
        return 'three hook files; reminded after the edit';
      },
    );
    await experiment.check(
      { name: 'ending a session makes the work it held ready again', operations: [], limit: LIMIT },
      async () => {
        const { ref: made } = await codex.create(`${label} held`);
        await codex.must('claim', made);
        await codex.must('session', 'end', '--summary', 'test over');
        const { status } = await claude.show(made);
        expectClaim(status === 'ready', status);
        return status;
      },
    );

    await finishEverything();
    rmSync(folder, { recursive: true, force: true });
  },
);

interface Plan {
  readonly items: Readonly<Record<string, WorkItem>>;
  readonly created: readonly string[];
}

/** Agents cannot cancel work, so what is left is finished instead; critical work waits for `people.ts`. */
async function finishEverything(): Promise<void> {
  const left = (await claude.read('ls', '--open', '-q', label, '--product', settings.product)) as {
    items: WorkItem[];
  };
  const byNewest = [...left.items].sort(
    (one, other) => Number(other.ref.slice(2)) - Number(one.ref.slice(2)),
  );
  for (const { ref } of byNewest) {
    await claude.run(['claim', ref, '--force']);
    await claude.run(['done', ref, '--outcome', 'ShowTape test over']);
  }
  await claude.run(['session', 'end']);
}
