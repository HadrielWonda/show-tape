import { expect, it } from 'vitest';
import { ramp } from './ramp.js';

const wait = async (milliseconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });

it('never has more calls in flight than the stage allows', async () => {
  let inFlight = 0;
  let most = 0;
  const operation = async (): Promise<void> => {
    inFlight += 1;
    most = Math.max(most, inFlight);
    await wait(5);
    inFlight -= 1;
  };
  const stages = await ramp(operation, { stages: [1, 4], millisecondsPerStage: 60, errorLimit: 0.05 });
  expect(most).toBe(4);
  expect(stages.map((stage) => stage.workers)).toEqual([1, 4]);
  expect(stages[1]?.calls).toBeGreaterThan(stages[0]?.calls ?? Infinity);
});

it('stops after the stage that passes the error limit', async () => {
  const failing = async (): Promise<never> => {
    await wait(2);
    throw new Error('503');
  };
  const stages = await ramp(failing, { stages: [1, 2, 4], millisecondsPerStage: 20, errorLimit: 0.05 });
  expect(stages).toHaveLength(1);
  expect(stages[0]?.errors).toBe(stages[0]?.calls);
});
