import { runExperiment } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from '@showtape/p6-work/cli-package';
import { DOCUMENTED, MESSAGE, WORKING } from './declarations.js';
import { brief, LinkedFolder } from './linked-folder.js';

/**
 * P6-apply: resources declared in files and synced with `ductape apply`. Nothing is ever sent through
 * them. The session type, the channel and the broker stay, and are updated by the next run.
 */
const LIMIT = 120_000;
/** Declared, deleted and declared again in every run. */
const DELETED_BROKER = 'showtape-deleted-events';
type Kind = keyof typeof WORKING;
const TYPES = { sessions: 'session', notifications: 'notification', events: 'event' } as const;
const folder = await LinkedFolder.open('apply');
const failure = (text: string): string => brief(/failed for .*/.exec(text)?.[0] ?? text);
const apply = async (kind: Kind, declaration: unknown, ...options: readonly string[]): Promise<string> => {
  folder.write(`ductape/${kind}.json`, [declaration]);
  return (await folder.run('apply', kind, ...options)).text;
};
const isThere = async (kind: Kind, tag: string = WORKING[kind].tag): Promise<boolean> => {
  const listed = (await folder.read('resources', TYPES[kind], 'list')) as {
    tag: string;
    deleted?: boolean;
  }[];
  return listed.some((resource) => resource.tag === tag && resource.deleted !== true);
};
const remove = async (kind: Kind, tag: string): Promise<boolean> =>
  (await folder.run('resources', TYPES[kind], 'delete', '--tag', tag)).isDone;

const identity = { id: 'P6-apply', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(identity, 'Apply: resources declared in files', async (experiment) => {
  await experiment.check(
    { name: 'a dry run says what would happen and changes nothing', operations: [], limit: LIMIT },
    async () => {
      const said = await apply('events', DOCUMENTED.events, '--dry-run');
      const listed = await folder.must('resources', 'event', 'list', '--json');
      expectClaim(said.includes('would create') && !listed.includes(DOCUMENTED.events.tag), brief(said));
      return brief(said);
    },
  );
  for (const kind of ['sessions', 'notifications', 'events'] as const) {
    await experiment.check(
      { name: `${kind}: the example in the docs can be applied`, operations: [], limit: LIMIT },
      async () => {
        const said = await apply(kind, DOCUMENTED[kind]);
        expectClaim(!said.includes('failed'), failure(said));
        return brief(said);
      },
    );
    await experiment.check(
      { name: `${kind}: applying the same file twice is safe`, operations: [], limit: LIMIT },
      async () => {
        await apply(kind, WORKING[kind]);
        expectClaim(await isThere(kind), 'not created');
        const again = await apply(kind, WORKING[kind]);
        expectClaim(!again.includes('failed'), failure(again));
        return brief(again);
      },
    );
  }
  await experiment.check(
    { name: 'a message in a channel can be applied twice', operations: [], limit: LIMIT },
    async () => {
      const channel = { ...WORKING.notifications, messages: [MESSAGE] };
      await apply('notifications', channel);
      const again = await apply('notifications', channel);
      expectClaim(!again.includes('failed'), failure(again));
      return brief(again);
    },
  );
  await experiment.check(
    { name: 'a failed apply fails the command, so CI notices', operations: [], limit: LIMIT },
    async () => {
      folder.write('ductape/events.json', [DOCUMENTED.events]);
      const { isDone, text } = await folder.run('apply', 'events');
      expectClaim(text.includes('failed'), 'the documented example works now: use another broken one');
      expectClaim(!isDone, 'it prints "create failed" and exits with 0, which means success');
      return 'the command fails';
    },
  );
  for (const kind of ['sessions', 'notifications'] as const)
    await experiment.check(
      { name: `${kind}: a deleted resource is gone`, operations: [], limit: LIMIT },
      async () => {
        const isDone = await remove(kind, WORKING[kind].tag);
        const isLeft = await isThere(kind);
        expectClaim(!isLeft, `the command ${isDone ? 'succeeds' : 'fails'}, and it is still there`);
        return 'gone';
      },
    );
  await experiment.check(
    { name: 'events: a deleted broker is gone, and can be declared again', operations: [], limit: LIMIT },
    async () => {
      const broker = { ...WORKING.events, tag: DELETED_BROKER };
      await apply('events', broker);
      await remove('events', DELETED_BROKER);
      expectClaim(!(await isThere('events', DELETED_BROKER)), 'not deleted');
      const said = await apply('events', broker);
      const isBack = await isThere('events', DELETED_BROKER);
      expectClaim(isBack, `deleted; then apply says "${brief(said)}", but there is no such broker`);
      return 'deleted, then created again';
    },
  );
  folder.remove();
});
