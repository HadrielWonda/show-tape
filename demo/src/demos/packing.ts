import { eventually, target, unique } from '@showtape/experiment-support';
import type { Stage } from '../stage/stage.js';
import { promise, type Demo, type Tell } from '../story.js';

const BROKER = 'showtape_rabbitmq';
const TOPIC = 'showtape_demo_packing';
const event = `${BROKER}:${TOPIC}`;
const ORDERS = 5;

interface Parcel {
  readonly batch?: string;
  readonly number?: number;
}

/** The checkout announces paid orders, and the packing desk hears about them. */
export function packingDemo({ client }: Stage): Demo {
  const desk: Parcel[] = [];
  const run = async (tell: Tell): Promise<string> => {
    const batch = unique('batch');
    const heard = (): Parcel[] => desk.filter((parcel) => parcel.batch === batch);
    for (let number = 1; number <= ORDERS; number += 1)
      await client.events.produce({ ...target, event, message: { batch, number } });
    tell(`The checkout announced ${String(ORDERS)} paid orders. It does not know who is listening.`);
    await eventually(async () => Promise.resolve(heard().length >= ORDERS));
    const order = heard()
      .map(({ number }) => String(number))
      .join(', ');
    tell(`The packing desk heard orders ${order}.`);
    promise(order === '1, 2, 3, 4, 5', `heard ${order}`);
    return 'Every order arrived once and in order, and neither side waits for the other.';
  };
  const prepare = async (): Promise<void> => {
    const { topics } = await client.events.fetch(target.product, BROKER);
    if (!topics.some(({ tag }) => tag === TOPIC))
      await client.events.topics.create(target.product, {
        name: TOPIC,
        tag: event,
        description: 'ShowTape demo: paid orders for the packing desk',
        sample: { batch: 'batch_1', number: 1 },
        idempotent: true,
      });
    const callback = async (message: Parcel): Promise<void> => {
      desk.push(message);
      return Promise.resolve();
    };
    await client.events.consume({ ...target, event, callback });
  };
  return { id: 'packing', needs: ['CLOUDAMQP_URL'], prepare, run };
}
