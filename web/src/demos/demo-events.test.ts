import { describe, expect, it } from 'vitest';
import { DemoEventReader } from './demo-events';
import { isTrack, SIDES } from './tracks';

describe('DemoEventReader', () => {
  it('puts lines back together wherever the stream was cut', () => {
    const reader = new DemoEventReader();

    expect(reader.read('{"at":1,"st')).toEqual([]);
    expect(reader.read('ep":"Paid"}\n{"at":2,"outcome":"Done"}\n{"at"')).toEqual([
      { at: 1, step: 'Paid' },
      { at: 2, outcome: 'Done' },
    ]);
  });
});

describe('tracks', () => {
  it('have ids of their own, and only those are known', () => {
    const ids = SIDES.flatMap(({ tracks }) => tracks.map(({ id }) => id));

    expect(new Set(ids).size).toBe(ids.length);
    expect(isTrack('refund')).toBe(true);
    expect(isTrack('../demos')).toBe(false);
  });
});
