import { newRoot } from '../browser/dom.js';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import {
  createDuctape,
  useDatabaseInsert,
  useDatabaseQuery,
  useFeatureSubscription,
  useDuctape,
  useMutation,
  useQuery,
} from '@ductape/vue';
import { expectClaim } from '@showtape/harness';
import { eventually, runExperiment, setup, sleep, unique } from '@showtape/experiment-support';
import {
  createApp,
  createSSRApp,
  defineComponent,
  h,
  ref,
  type App,
  type Ref,
  type VNode,
  type Component,
} from 'vue';
import { renderToString } from 'vue/server-renderer';
import { RealtimeStub } from '../browser/realtime-stub.js';
import { browserConfig, countOrders, ORDERS, signIn, type Order } from '../browser/shop-data.js';

/** P6-vue: components that use Ductape through @ductape/vue, drawn on a simulated page. */
/** Generous, because a slow connection is not a failure of the package. */
const LIMIT = 240_000;
const find = createRequire(createRequire(import.meta.url).resolve('@ductape/vue'));
const versionOf = (folder: string): string =>
  (JSON.parse(readFileSync(`${folder}package.json`, 'utf8')) as { version: string }).version;
const folderOf = (file: string): string => file.replace(/dist[\\/][^\\/]*$/, '');
const version = versionOf(folderOf(find.resolve('@ductape/vue')));

const waitFor = async (root: HTMLElement, text: string, milliseconds = 60_000): Promise<string> => {
  await eventually(async () => Promise.resolve(root.textContent.includes(text)), milliseconds).catch(
    () => undefined,
  );
  return root.textContent.slice(0, 300);
};
function mount(component: Component, options: object = {}): { root: HTMLElement; app: App } {
  const root = newRoot();
  const app = createApp(component);
  app.use(createDuctape({ ...browserConfig, ...options }));
  app.mount(root);
  return { root, app };
}
/** A component that shows an order; the session goes with the query or, as in React, with the app. */
const orders = (query: object): Component =>
  defineComponent(() => {
    const { data, error, isFetched } = useDatabaseQuery<Order>('orders', { ...ORDERS, ...query });
    return () => {
      if (error.value) return h('p', `error: ${error.value.message}`);
      if (!isFetched.value) return h('p', 'loading');
      return h('p', `customer: ${data.value?.data.map((order) => order.customer).join() ?? 'none'}`);
    };
  });

type Insert = () => {
  mutate: (input: object) => Promise<unknown>;
  isSuccess: Ref<boolean>;
  error: Ref<Error | null>;
};
/** What useDatabaseInsert should do: pass everything it is given to the client. */
const insertWithClient: Insert = () =>
  useMutation(async (client, input: object) => client.databases.insert(input as never));

/** Saves an order with a click, and counts on the server how many were stored. */
async function saveOnce(useInsert: Insert, session: string): Promise<string> {
  const id = unique('vue');
  const component = defineComponent(() => {
    const { mutate, isSuccess, error } = useInsert();
    const onClick = (): void => {
      mutate({ ...ORDERS, data: { id, customer: 'vue' }, session }).catch(() => undefined);
    };
    const words = (): string => (error.value ? `error: ${error.value.message}` : 'ready');
    return (): VNode => h('button', { onClick }, isSuccess.value ? 'saved' : words());
  });
  const { root, app } = mount(component);
  root.querySelector('button')?.click();
  const isDone = async (): Promise<boolean> => Promise.resolve(/saved|error/.test(root.textContent));
  await eventually(isDone, 120_000).catch(() => undefined);
  const shown = root.textContent;
  const rows = await countOrders(id);
  app.unmount();
  expectClaim(shown === 'saved' && rows === 1, `${shown}; rows: ${String(rows)}`);
  return 'saved; rows: 1';
}

/** Any execution will do: the stand-in server never answers. A database subscription needs a connection that Ductape refuses (ductape-emails#63). */
const EXECUTION = { feature: 'showtape_flow_sleep', executionId: 'any' };
const identity = { id: 'P6-vue', sdk: 'typescript', sdkVersion: `vue ${version}` } as const;
await runExperiment(identity, 'Vue: composables for data, sign-in and realtime', async (experiment) => {
  const session = await setup(async () => signIn('ada'));
  const where = { id: 'order_ada' };

  await experiment.check(
    { name: 'useDatabaseQuery shows an order', operations: [], limit: LIMIT },
    async () => {
      const { root, app } = mount(orders({ where, session }));
      const shown = await waitFor(root, 'customer: ada');
      app.unmount();
      expectClaim(shown === 'customer: ada', shown);
      return shown;
    },
  );
  await experiment.check(
    { name: 'one session can be set for the whole app, as in React', operations: [], limit: LIMIT },
    async () => {
      const { root, app } = mount(orders({ where }), { session });
      const shown = await waitFor(root, 'customer: ada', 45_000);
      app.unmount();
      const client = versionOf(folderOf(find.resolve('@ductape/client')));
      expectClaim(shown === 'customer: ada', `${shown}; it uses @ductape/client ${client}, React uses 0.0.6`);
      return shown;
    },
  );
  await experiment.check(
    { name: 'useDatabaseQuery shows what went wrong', operations: [], limit: LIMIT },
    async () => {
      const { root, app } = mount(orders({ where, session, table: 'showtape_no_such_table' }));
      const shown = await waitFor(root, 'error:');
      app.unmount();
      expectClaim(shown.startsWith('error:') && !shown.includes('status code'), shown);
      return shown;
    },
  );
  await experiment.check(
    { name: 'useDatabaseInsert saves an order once', operations: [], limit: LIMIT },
    async () => saveOnce(useDatabaseInsert as never, session),
  );
  await experiment.check(
    { name: 'useMutation with the client saves the same order', operations: [], limit: LIMIT },
    async () => saveOnce(insertWithClient, session),
  );
  await experiment.check(
    { name: 'a query that waits for sign-in runs once enabled', operations: [], limit: LIMIT },
    async () => {
      const isSignedIn = ref(false);
      const { root, app } = mount(
        defineComponent(() => {
          const { data } = useQuery('greeting', async () => Promise.resolve('hello'), {
            enabled: isSignedIn,
          });
          return (): VNode => h('p', data.value ?? 'nothing');
        }),
      );
      const before = root.textContent;
      isSignedIn.value = true;
      const after = await waitFor(root, 'hello', 3000);
      app.unmount();
      expectClaim(before === 'nothing' && after === 'hello', `${before}, then ${after}`);
      return `${before}, then ${after}`;
    },
  );
  await experiment.check(
    { name: 'a page can be drawn on the server first', operations: [], limit: LIMIT },
    async () => {
      const app = createSSRApp(orders({ where, session }));
      app.use(createDuctape(browserConfig));
      const html = await renderToString(app);
      expectClaim(html === '<p>loading</p>', html);
      return html;
    },
  );
  await experiment.check(
    { name: 'a subscription starts when the connection does', operations: [], limit: LIMIT },
    async () => {
      const realtime = await RealtimeStub.start();
      const live = defineComponent(() => {
        const ductape = useDuctape();
        const { isSubscribed } = useFeatureSubscription(EXECUTION);
        const words = (): string =>
          `${ductape.isConnected ? 'connected' : 'not connected'}, ${isSubscribed.value ? 'subscribed' : 'not subscribed'}`;
        return (): VNode => h('p', words());
      });
      const { root, app } = mount(live, { autoConnect: true, wsUrl: realtime.url });
      await waitFor(root, 'connected, subscribed', 15_000);
      await sleep(1000);
      const shown = root.textContent;
      app.unmount();
      realtime.stop();
      expectClaim(
        shown === 'connected, subscribed',
        `${shown}; messages to the server: ${String(realtime.received.length)}`,
      );
      return `${shown}, against a local stand-in server`;
    },
  );
});
