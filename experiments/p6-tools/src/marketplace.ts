import { runExperiment } from '@showtape/experiment-support';
import { expectClaim } from '@showtape/harness';
import { CLI_VERSION } from '@showtape/p6-work/cli-package';
import { LinkedFolder } from './linked-folder.js';

/** P6-marketplace: finding a ready-made app. It only reads. */
interface Found {
  readonly items: readonly { readonly tag: string; readonly categories: readonly string[] }[];
}
interface App {
  readonly tag: string;
  readonly actions: readonly { readonly name: string }[];
}
/** Generous, because Paystack's definition alone is 1.5 MB and is sent uncompressed. */
const LIMIT = 180_000;
const folder = await LinkedFolder.open('marketplace');
const search = async (...terms: readonly string[]): Promise<Found> =>
  (await folder.read('marketplace', 'search', ...terms)) as Found;
const tagsOf = (found: Found): string => found.items.map((item) => item.tag).join(', ') || 'nothing';

const identity = { id: 'P6-marketplace', sdk: 'cli', sdkVersion: CLI_VERSION } as const;
await runExperiment(identity, 'Marketplace: finding an app and its actions', async (experiment) => {
  await experiment.check(
    { name: 'a search for payments finds Paystack', operations: [], limit: LIMIT },
    async () => {
      const found = tagsOf(await search('payments'));
      expectClaim(found.includes('paystack'), found);
      return found;
    },
  );
  await experiment.check(
    { name: 'a category lists only the apps in it', operations: [], limit: LIMIT },
    async () => {
      const listed = (await folder.read('marketplace', 'list', '--category', 'e commerce')) as Found;
      const isRight = listed.items.every((item) => item.categories.includes('E Commerce'));
      const none = (await folder.read('marketplace', 'list', '--category', 'showtape')) as Found;
      expectClaim(isRight && listed.items.length > 0 && none.items.length === 0, tagsOf(listed));
      return tagsOf(listed);
    },
  );
  await experiment.check({ name: "an app's actions are listed", operations: [], limit: LIMIT }, async () => {
    const app = (await folder.read('marketplace', 'get', 'monnify:refunds')) as App;
    const names = app.actions.map((action) => action.name).join(', ');
    expectClaim(names.includes('Initiate Refund'), names);
    return names;
  });
  await experiment.check(
    { name: 'a search finds an app by what it can do', operations: [], limit: LIMIT },
    async () => {
      const app = (await folder.read('marketplace', 'get', 'paystack')) as App;
      const { name } = app.actions.find((action) => action.name === 'Verify Transaction') ?? { name: '' };
      expectClaim(name !== '', 'Paystack no longer has this action');
      const found = tagsOf(await search(name));
      expectClaim(
        found.split(', ').includes('paystack'),
        `Paystack has "${name}", but searching for it gives: ${found}`,
      );
      return found;
    },
  );
  await experiment.check(
    { name: 'an unknown app is refused with a clear message', operations: [], limit: LIMIT },
    async () => {
      const { isDone, text } = await folder.run('marketplace', 'get', 'showtape-no-such-app');
      expectClaim(!isDone && text.includes('not found'), text);
      return text;
    },
  );
  folder.remove();
});
