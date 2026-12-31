import { describe, expect, it } from 'vitest';
import type { Demo } from '../story.js';
import { Programme } from './programme.js';

const tell = (): void => undefined;

function demo(id: string, changes: Partial<Demo> = {}): Demo {
  const run = async (): Promise<string> => Promise.resolve(`${id} done`);
  return { id, needs: [], prepare: async () => Promise.resolve(), run, ...changes };
}

describe('Programme', () => {
  it('runs a prepared demo and refuses one that is not prepared or not known', async () => {
    const programme = new Programme([demo('stock')]);
    await expect(programme.run('stock', { tell, input: '' })).rejects.toThrow('not ready');

    await programme.prepare();

    await expect(programme.run('stock', { tell, input: '' })).resolves.toBe('stock done');
    await expect(programme.run('other', { tell, input: '' })).rejects.toThrow('not ready');
  });

  it('names a missing key, and keeps preparing the others when one fails', async () => {
    const broken = async (): Promise<void> => Promise.reject(new Error('no answer'));
    const programme = new Programme([
      demo('keyless', { needs: ['SHOWTAPE_TEST_MISSING_KEY'] }),
      demo('broken', { prepare: broken }),
      demo('fine'),
    ]);

    await programme.prepare();

    expect(programme.readiness()).toEqual([
      { id: 'keyless', state: 'unavailable', reason: 'Needs SHOWTAPE_TEST_MISSING_KEY' },
      { id: 'broken', state: 'unavailable', reason: 'no answer' },
      { id: 'fine', state: 'ready' },
    ]);
  });

  it('tries again when a sleeping database misses the first connection', async () => {
    let tries = 0;
    const prepare = async (): Promise<void> => {
      tries += 1;
      return tries < 3 ? Promise.reject(new Error('timeout')) : Promise.resolve();
    };
    const programme = new Programme([demo('sleepy', { prepare })]);

    await programme.prepare();

    expect(programme.readiness()).toEqual([{ id: 'sleepy', state: 'ready' }]);
  });

  it('runs one demo at a time, also after a failure', async () => {
    const events: string[] = [];
    const slow = async (): Promise<string> => {
      events.push('slow starts');
      await new Promise((resolve) => setTimeout(resolve, 20));
      events.push('slow ends');
      throw new Error('broken promise');
    };
    const quick = async (): Promise<string> => {
      events.push('quick');
      return Promise.resolve('');
    };
    const programme = new Programme([demo('slow', { run: slow }), demo('quick', { run: quick })]);
    await programme.prepare();

    const first = programme.run('slow', { tell, input: '' });
    const second = programme.run('quick', { tell, input: '' });

    await expect(first).rejects.toThrow('broken promise');
    await second;
    expect(events).toEqual(['slow starts', 'slow ends', 'quick']);
  });
});
