import { newRoot } from '../browser/dom.js';
import { createRequire } from 'node:module';
import {
  DuctapeProvider,
  useDatabaseInsert,
  useDatabaseQuery,
  useFeatureSubscription,
  useDuctape,
  useQuery,
  type IDuctapeClientConfig,
} from '@ductape/react';
import { expectClaim } from '@showtape/harness';
import { eventually, runExperiment, setup, sleep, unique } from '@showtape/experiment-support';
import { StrictMode, type JSX, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { RealtimeStub } from '../browser/realtime-stub.js';
import { browserConfig, countOrders, ORDERS, signIn, type Order } from '../browser/shop-data.js';

/** P6-react: components that use Ductape through @ductape/react, drawn on a simulated page. */
const { version } = JSON.parse(
  await (
    await import('node:fs/promises')
  ).readFile(
    createRequire(import.meta.url)
      .resolve('@ductape/react')
      .replace(/dist.*$/, 'package.json'),
    'utf8',
  ),
) as { version: string };
/** Generous, because a slow connection is not a failure of the package. */
const LIMIT = 240_000;
const isIn =
  (text: string, root: HTMLElement): (() => Promise<boolean>) =>
  async () =>
    Promise.resolve(root.textContent.includes(text));
/** Waits for text on the page, and returns what it shows either way. */
const waitFor = async (root: HTMLElement, text: string, milliseconds = 60_000): Promise<string> => {
  await eventually(isIn(text, root), milliseconds).catch(() => undefined);
  return root.textContent.slice(0, 300);
};

/** Draws an app inside the provider. Calling `draw` again changes its configuration, as a login would. */
function mount(
  children: ReactNode,
  autoConnect = false,
): { root: HTMLElement; draw: (config: IDuctapeClientConfig) => void; unmount: () => void } {
  const root = newRoot();
  const app = createRoot(root);
  return {
    root,
    draw: (config): void => {
      app.render(
        <StrictMode>
          <DuctapeProvider config={config} autoConnect={autoConnect}>
            {children}
          </DuctapeProvider>
        </StrictMode>,
      );
    },
    unmount: (): void => {
      app.unmount();
    },
  };
}

function Orders({ id, table = ORDERS.table }: { id: string; table?: string }): JSX.Element {
  const query = { ...ORDERS, table, where: { id } };
  const { data, error, isLoading } = useDatabaseQuery<Order>(['orders', table, id], query);
  if (isLoading) return <p>loading</p>;
  if (error) return <p>error: {error.message}</p>;
  return <p>customer: {data?.data.map((order) => order.customer).join() ?? 'none'}</p>;
}

/** Any execution will do: the stand-in server never answers. A database subscription needs a connection that Ductape refuses (ductape-emails#63). */
const EXECUTION = { feature: 'showtape_flow_sleep', executionId: 'any' };
const identity = { id: 'P6-react', sdk: 'typescript', sdkVersion: `react ${version}` } as const;
await runExperiment(identity, 'React: hooks for data, sign-in and realtime', async (experiment) => {
  const session = await setup(async () => signIn('ada'));
  const signedIn: IDuctapeClientConfig = { ...browserConfig, session };

  await experiment.check(
    { name: 'useDatabaseQuery shows an order', operations: [], limit: LIMIT },
    async () => {
      const app = mount(<Orders id="order_ada" />);
      app.draw(signedIn);
      const shown = await waitFor(app.root, 'customer: ada');
      app.unmount();
      expectClaim(shown === 'customer: ada', shown);
      return shown;
    },
  );
  await experiment.check(
    { name: 'useDatabaseQuery shows what went wrong', operations: [], limit: LIMIT },
    async () => {
      const app = mount(<Orders id="order_ada" table="showtape_no_such_table" />);
      app.draw(signedIn);
      const shown = await waitFor(app.root, 'error:');
      app.unmount();
      expectClaim(shown.startsWith('error:') && !shown.includes('status code'), shown);
      return shown;
    },
  );
  await experiment.check(
    { name: 'useDatabaseInsert saves an order once', operations: [], limit: LIMIT },
    async () => {
      const id = unique('react');
      const app = mount(<AddOrder id={id} />);
      app.draw(signedIn);
      await waitFor(app.root, 'ready');
      app.root.querySelector('button')?.click();
      const shown = await waitFor(app.root, 'saved');
      const rows = await countOrders(id);
      app.unmount();
      expectClaim(shown.includes('saved') && rows === 1, `${shown}; rows: ${String(rows)}`);
      return `${shown}; rows: 1`;
    },
  );
  await experiment.check(
    { name: 'a query runs again after the customer signs in', operations: [], limit: LIMIT },
    async () => {
      const app = mount(<Orders id="order_ada" />);
      app.draw(browserConfig);
      const before = await waitFor(app.root, 'error:');
      app.draw(signedIn);
      const after = await waitFor(app.root, 'customer: ada', 45_000);
      app.unmount();
      expectClaim(after === 'customer: ada', `signed out: "${before}"; 45 s after signing in: "${after}"`);
      return `signed out: "${before}"; signed in: "${after}"`;
    },
  );
  await experiment.check(
    { name: 'a slow answer for an old key does not replace the new one', operations: [], limit: LIMIT },
    async () => {
      const root = newRoot();
      const app = createRoot(root);
      const draw = (name: string, delay: number): void => {
        app.render(
          <DuctapeProvider config={browserConfig}>
            <Slow name={name} delay={delay} />
          </DuctapeProvider>,
        );
      };
      draw('first', 1000);
      await sleep(200);
      draw('second', 100);
      await sleep(1500);
      const shown = root.textContent;
      app.unmount();
      expectClaim(shown === 'asked for second, shows second', shown);
      return shown;
    },
  );
  await experiment.check(
    { name: 'a page can be drawn on the server first', operations: [], limit: LIMIT },
    async () => {
      const html = renderToString(
        <DuctapeProvider config={signedIn}>
          <Orders id="order_ada" />
        </DuctapeProvider>,
      );
      expectClaim(html === '<p>loading</p>', html);
      return Promise.resolve(html);
    },
  );
  await experiment.check(
    { name: 'a subscription starts when the connection does', operations: [], limit: LIMIT },
    async () => {
      const realtime = await RealtimeStub.start();
      const app = mount(<Live />, true);
      app.draw({ ...signedIn, wsUrl: realtime.url });
      const shown = await waitFor(app.root, 'connected, subscribed', 15_000);
      await sleep(300);
      app.unmount();
      realtime.stop();
      expectClaim(
        shown === 'connected, subscribed' && realtime.received.length > 0,
        `${shown}; messages: ${String(realtime.received.length)}`,
      );
      return `${shown}, against a local stand-in server`;
    },
  );
});

function AddOrder({ id }: { id: string }): JSX.Element {
  const { mutate, isSuccess, error } = useDatabaseInsert<Order>();
  const click = (): void => {
    mutate({ ...ORDERS, data: { id, customer: 'react' } });
  };
  return <button onClick={click}>{error?.message ?? (isSuccess ? 'saved' : 'ready')}</button>;
}

function Slow({ name, delay }: { name: string; delay: number }): JSX.Element {
  const { data } = useQuery(name, async () => {
    await sleep(delay);
    return name;
  });
  return <>{`asked for ${name}, shows ${data ?? 'nothing'}`}</>;
}

function Live(): JSX.Element {
  const { isConnected } = useDuctape();
  const { isSubscribed } = useFeatureSubscription(EXECUTION);
  return (
    <>{`${isConnected ? 'connected' : 'not connected'}, ${isSubscribed ? 'subscribed' : 'not subscribed'}`}</>
  );
}
