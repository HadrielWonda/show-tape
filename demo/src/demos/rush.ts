import { target, unique } from '@showtape/experiment-support';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const LIMIT = 'showtape_demo_checkout';
const ALLOWED = 5;
const TRIES = 10;

/** One customer, or a bot, hits checkout ten times at once. */
export function rushDemo({ client }: Stage): Demo {
  const run = async (tell: Tell): Promise<string> => {
    const values = { customer: unique('customer') };
    tell(`The rule: each customer gets ${String(ALLOWED)} checkouts in 30 seconds.`);
    tell(`One customer sends ${String(TRIES)} at the same moment.`);
    const answers = await Promise.all(
      Array.from({ length: TRIES }, async () => client.rateLimit.run({ ...target, tag: LIMIT, values })),
    );
    const allowed = answers.filter((answer) => answer.allowed).length;
    tell(`${String(allowed)} went through. ${String(TRIES - allowed)} were turned away.`);
    promise(allowed === ALLOWED, `${String(allowed)} went through`);
    return `Exactly ${String(ALLOWED)}, even though they all arrived together.`;
  };
  const prepare = async (): Promise<void> => {
    client.rateLimit.define({
      tag: LIMIT,
      key: ['customer'],
      limit: ALLOWED,
      window: '30s',
      failurePolicy: 'fail_closed',
    });
    return Promise.resolve();
  };
  return { id: 'rush', needs: ['REDIS_URL'], prepare, run };
}
