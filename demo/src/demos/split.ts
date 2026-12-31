import { target, unique } from '@showtape/experiment-support';
import { accessTag } from '@showtape/p2-commerce/provider-app';
import { EMAIL_BACKUP, EMAIL_PRIMARY } from '@showtape/p2-commerce/providers';
import type { Client } from '@showtape/platform';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const QUOTA = 'showtape_email_split';
const MESSAGES = 40;

type Quota = Parameters<Client['quota']['define']>[0];
type QuotaContext = Parameters<Quota['handler']>[0];

/** Shares the messages between two providers by weight. */
export function splitDemo({ client, email, backupEmail, emailApps }: Stage): Demo {
  const run = async (tell: Tell): Promise<string> => {
    const to = `${unique('customer')}@example.com`;
    tell(`${String(MESSAGES)} receipts are waiting. The rule: 75% to provider A, 25% to provider B.`);
    const send = async (): Promise<unknown> =>
      client.quota.run({ ...target, tag: QUOTA, input: { to, text: 'Paid' } });
    for (let sent = 0; sent < MESSAGES; sent += 10) await Promise.all(Array.from({ length: 10 }, send));
    const first = email.ledger.effects('email', to).length;
    const second = backupEmail.ledger.effects('email', to).length;
    tell(`Provider A delivered ${String(first)}. Provider B delivered ${String(second)}.`);
    promise(first + second === MESSAGES && second > 0, `${String(first + second)} delivered`);
    return `All ${String(MESSAGES)} arrived. The split is one setting in Ductape.`;
  };
  const prepare = async (): Promise<void> => {
    await emailApps;
    const existing = await client.quota.fetch(target.product, QUOTA).catch(() => null);
    if (existing) return;
    await client.quota.create(target.product, await client.quota.define(definition()));
  };
  return { id: 'split', needs: [], prepare, run };
}

function definition(): Quota {
  return {
    tag: QUOTA,
    name: 'ShowTape email split',
    input: { to: { type: 'string', required: true }, text: { type: 'string', required: true } },
    handler: (ctx: QuotaContext) => {
      addProvider(ctx, { name: 'primary', weight: 75, app: accessTag(EMAIL_PRIMARY) });
      addProvider(ctx, { name: 'backup', weight: 25, app: accessTag(EMAIL_BACKUP) });
      return Promise.resolve();
    },
  } as unknown as Quota;
}

function addProvider(
  ctx: QuotaContext,
  { name, weight, app }: { readonly name: string; readonly weight: number; readonly app: string },
): void {
  // The SDK cannot build a quota on an action without a declared response (ductape-emails#52).
  ctx.provider(name).weight(weight).app(app).action('send_replied').mapInput(toBody);
}

function toBody(input: unknown): never {
  const { to, text } = input as { to: string; text: string };
  return { body: { to, text } } as never;
}
