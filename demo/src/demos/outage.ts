import { eventually, target, unique } from '@showtape/experiment-support';
import { accessTag } from '@showtape/p2-commerce/provider-app';
import { EMAIL_PRIMARY } from '@showtape/p2-commerce/providers';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const DOWN_TWICE = [{ route: 'POST /send', kind: 'status', status: 503, times: 2 }] as const;

/** The email provider goes down while a receipt is being sent. */
export function outageDemo({ jobs, email, emailApps }: Stage): Demo {
  const run = async (tell: Tell): Promise<string> => {
    const text = unique('receipt');
    const tries = (): number =>
      email.ledger.calls('/send').filter(({ body }) => (body as { text?: string }).text === text).length;
    const delivered = (): number =>
      email.ledger.effects('email').filter(({ detail }) => detail.text === text).length;
    email.faults.configure(DOWN_TWICE);
    tell('The email provider goes down. A customer has just paid and is owed a receipt.');
    const input = { body: { to: 'ada@example.com', text } };
    const action = { app: accessTag(EMAIL_PRIMARY), action: 'send_replied' };
    await jobs.api.dispatch({ ...target, ...action, input, retries: 3 });
    tell('The receipt is handed to a background job.');
    await eventually(async () => Promise.resolve(tries() >= 1), 20_000);
    tell('First try: the provider is down. Ductape will try again.');
    await eventually(async () => Promise.resolve(tries() >= 2), 20_000);
    tell('Second try: still down. Ductape waits longer this time.');
    await eventually(async () => Promise.resolve(delivered() >= 1), 20_000);
    tell('Third try: the provider is back, and the receipt is delivered.');
    promise(delivered() === 1, `${String(delivered())} receipts`);
    return 'One receipt arrived, late but not lost.';
  };
  const release = async (tell: Tell): Promise<string> =>
    run(tell).finally(() => {
      email.faults.configure([]);
    });
  const prepare = async (): Promise<void> => {
    await emailApps;
  };
  return { id: 'outage', needs: ['REDIS_URL'], prepare, run: release };
}
