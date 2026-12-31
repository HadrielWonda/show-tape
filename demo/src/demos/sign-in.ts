import { target, unique } from '@showtape/experiment-support';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const TAG = 'showtape_customer';

/** Signs a customer in, then tries the pass again after changing one character. */
export function signInDemo({ client }: Stage): Demo {
  const isValid = async (token: string, env: string): Promise<boolean> =>
    client.sessions.verify({ product: target.product, env, tag: TAG, token }).then(
      ({ valid }) => valid,
      () => false,
    );
  const run = async (tell: Tell): Promise<string> => {
    const data = { customerId: unique('cus'), email: 'ada@example.com' };
    const { token } = await client.sessions.start({ ...target, tag: TAG, data });
    tell('Ada signs in and gets a pass that lasts one hour.');
    const real = await isValid(token, target.env);
    tell(`Her pass is checked: ${real ? 'accepted' : 'refused'}.`);
    const forged = await isValid(alter(token), target.env);
    tell(`Someone changes the pass slightly: ${forged ? 'accepted' : 'refused'}.`);
    const elsewhere = await isValid(token, 'stg');
    tell(`The real pass is tried on another system: ${elsewhere ? 'accepted' : 'refused'}.`);
    promise(real && !forged && !elsewhere, 'the wrong pass was accepted or refused');
    return 'Only the real pass works, and only where it was issued.';
  };
  const prepare = async (): Promise<void> => {
    const existing: unknown = await client.sessions.fetch(target.product, TAG).catch(() => null);
    if (!existing) await client.sessions.create(target.product, definition());
  };
  return { id: 'sign-in', needs: [], prepare, run };
}

/** Changes one character in the middle of the signature. */
function alter(token: string): string {
  const at = token.lastIndexOf('.') + 5;
  return `${token.slice(0, at)}${token[at] === 'A' ? 'B' : 'A'}${token.slice(at + 1)}`;
}

function definition(): never {
  return {
    name: TAG,
    tag: TAG,
    description: 'ShowTape customer session',
    expiry: 1,
    period: 'hours',
    selector: '$Session{customerId}',
    schema: { customerId: 'cus_1', email: 'a@example.com' },
  } as never;
}
