import { CheckBlocked, expectClaim, expectRefusal } from '@showtape/harness';
import { describeError } from '@showtape/harness';
import { openClient, runExperiment, setup, sleep, target, unique } from '@showtape/experiment-support';

const TAG = 'showtape_customer';
const SHORT_TAG = 'showtape_short_lived';

await runExperiment('P1-sessions', 'Sessions: start, verify, refresh, revoke, list', async (experiment) => {
  const client = openClient();
  const definition = (tag: string, expiry: number, period: string): never =>
    ({
      name: tag,
      tag,
      description: 'ShowTape customer session',
      expiry,
      period,
      selector: '$Session{customerId}',
      schema: { customerId: 'cus_1', email: 'a@example.com' },
    }) as never;

  await experiment.check(
    {
      name: 'a session type can be created and read back',
      operations: ['sessions.create', 'sessions.fetch', 'sessions.list'],
    },
    async () => {
      for (const [tag, expiry, period] of [
        [TAG, 1, 'hours'],
        [SHORT_TAG, 3, 'secs'],
      ] as const) {
        const existing: unknown = await client.sessions.fetch(target.product, tag).catch(() => null);
        if (!existing) await client.sessions.create(target.product, definition(tag, expiry, period));
      }
      const fetched = await client.sessions.fetch(target.product, TAG);
      const listed = await client.sessions.list(target.product);
      expectClaim(
        fetched.tag === TAG && listed.some((session) => session.tag === TAG),
        `fetched ${fetched.tag}, listed ${String(listed.length)}`,
      );
      return `stored with expiry ${String(fetched.expiry)} ${fetched.period}, selector ${fetched.selector}`;
    },
  );

  const customerId = unique('cus');
  const start = async (
    tag = TAG,
    id = customerId,
  ): Promise<{ token: string; refreshToken: string; sessionId?: string }> =>
    client.sessions.start({ ...target, tag, data: { customerId: id, email: 'a@example.com' } });
  const session = await setup(() => start().catch((error: unknown) => describeError(error)));
  const started = (): { token: string; refreshToken: string; sessionId?: string } => {
    if (typeof session === 'string') throw new CheckBlocked(`sessions.start failed: ${session}`);
    return session;
  };

  await experiment.check(
    { name: 'start issues a token, a refresh token and a session id', operations: ['sessions.start'] },
    async () => {
      const { token, refreshToken, sessionId } = started();
      expectClaim(
        Boolean(token && refreshToken && sessionId),
        `fields: ${Object.keys(session as object).join(', ')}`,
      );
      return Promise.resolve('all three present');
    },
  );
  await experiment.check(
    { name: 'verify accepts the token and returns the session data', operations: ['sessions.verify'] },
    async () => {
      const result = await client.sessions.verify({ ...target, tag: TAG, token: started().token });
      expectClaim(result.valid && result.data?.customerId === customerId, JSON.stringify(result));
      return 'valid, with the customerId it was started with';
    },
  );
  await experiment.check(
    { name: 'verify rejects a tampered token', operations: ['sessions.verify'] },
    async () => {
      const { token } = started();
      const middle = Math.floor(token.length / 2);
      const tampered = `${token.slice(0, middle)}${token[middle] === 'A' ? 'B' : 'A'}${token.slice(middle + 1)}`;
      const result = await client.sessions
        .verify({ ...target, tag: TAG, token: tampered })
        .catch((error: unknown) => ({ valid: false, reason: describeError(error) }));
      expectClaim(!result.valid, 'a token with one character changed was accepted');
      return JSON.stringify(result);
    },
  );
  await experiment.check(
    { name: 'a dev token is not valid in stg', operations: ['sessions.verify'] },
    async () => {
      const result = await client.sessions
        .verify({ ...target, env: 'stg', tag: TAG, token: started().token })
        .catch((error: unknown) => ({ valid: false, reason: describeError(error) }));
      expectClaim(!result.valid, 'the dev token verified in stg');
      return JSON.stringify(result);
    },
  );
  await experiment.check(
    { name: 'listActive shows the running session', operations: ['sessions.listActive'] },
    async () => {
      started();
      const result = await client.sessions.listActive({ ...target, tag: TAG, identifier: customerId });
      expectClaim(
        result.sessions.length === 1,
        `${String(result.sessions.length)} sessions for this customer, total ${String(result.total)}`,
      );
      return `1 session, fields ${Object.keys(result.sessions[0] ?? {}).join(', ')}`;
    },
  );
  await experiment.check(
    { name: 'refresh issues a working new token', operations: ['sessions.refresh', 'sessions.verify'] },
    async () => {
      const other = await start(TAG, unique('cus'));
      const renewed = await client.sessions.refresh({
        ...target,
        tag: TAG,
        refreshToken: other.refreshToken,
      });
      const verified = await client.sessions.verify({ ...target, tag: TAG, token: renewed.token });
      const reused = await client.sessions
        .refresh({ ...target, tag: TAG, refreshToken: other.refreshToken })
        .then(
          () => 'still accepted',
          () => 'refused',
        );
      expectClaim(verified.valid && renewed.token !== other.token, `valid ${String(verified.valid)}`);
      return `new token valid; using the old refresh token a second time (no rotation configured): ${reused}`;
    },
  );
  await experiment.check(
    {
      name: 'revoke by session id ends that session',
      security: true,
      operations: ['sessions.revoke', 'sessions.verify'],
    },
    async () => {
      const doomed = await start(TAG, unique('cus'));
      await client.sessions.revoke({
        ...target,
        tag: TAG,
        ...(doomed.sessionId === undefined ? {} : { sessionId: doomed.sessionId }),
      });
      const result = await client.sessions
        .verify({ ...target, tag: TAG, token: doomed.token })
        .catch((error: unknown) => ({ valid: false, reason: describeError(error) }));
      expectClaim(!result.valid, 'the revoked token still verifies');
      return JSON.stringify(result);
    },
  );
  await experiment.check(
    {
      name: 'revoke by identifier ends every session of that customer',
      security: true,
      operations: ['sessions.revoke'],
    },
    async () => {
      const id = unique('cus');
      const tokens = [await start(TAG, id), await start(TAG, id)].map(({ token }) => token);
      await client.sessions.revoke({ ...target, tag: TAG, identifier: id });
      const valid = await Promise.all(
        tokens.map((token) =>
          client.sessions.verify({ ...target, tag: TAG, token }).then(
            (result) => result.valid,
            () => false,
          ),
        ),
      );
      expectClaim(!valid.includes(true), `still valid after revoke: ${JSON.stringify(valid)}`);
      return 'both tokens refused';
    },
  );
  await experiment.check(
    {
      name: 'a token stops verifying after its expiry (3 s)',
      operations: ['sessions.start', 'sessions.verify'],
    },
    async () => {
      const brief = await start(SHORT_TAG);
      const before = await client.sessions.verify({ ...target, tag: SHORT_TAG, token: brief.token }).then(
        (result) => result.valid,
        () => false,
      );
      await sleep(5000);
      const after = await client.sessions.verify({ ...target, tag: SHORT_TAG, token: brief.token }).then(
        (result) => result.valid,
        () => false,
      );
      expectClaim(!after, `valid at once: ${String(before)}, valid after 5 s: ${String(after)}`);
      return `valid at once: ${String(before)}, valid after 5 s: false`;
    },
  );
  await experiment.check(
    { name: 'start refuses data without the selector field', operations: ['sessions.start'] },
    async () => {
      const refusal = await expectRefusal(
        () => client.sessions.start({ ...target, tag: TAG, data: { email: 'a@example.com' } }),
        'start without customerId',
      );
      return describeError(refusal);
    },
  );
  await experiment.check(
    {
      name: 'the dashboard and user list answer',
      operations: ['sessions.fetchDashboard', 'sessions.fetchUsers'],
    },
    async () => {
      const dashboard = await client.sessions.fetchDashboard({
        product: target.product,
        session: TAG,
        env: target.env,
      });
      const users = await client.sessions.fetchUsers({
        product: target.product,
        session: TAG,
        env: target.env,
      });
      return `dashboard ${JSON.stringify(dashboard).slice(0, 160)}; users ${JSON.stringify(users).slice(0, 80)}`;
    },
  );
});
