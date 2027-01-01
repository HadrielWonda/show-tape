import { describe, expect, it } from 'vitest';
import { isUnreachable, withRetry } from './retry.js';

const offline = Object.assign(new Error('Unable to reach Ductape'), { details: { code: 'NETWORK_ERROR' } });
const refused = Object.assign(new Error('No'), { details: { code: 'HTTP_ERROR' } });

function failing(times: number, error: Error): { call: () => Promise<string>; count: () => number } {
  let count = 0;
  const call = (): Promise<string> => {
    count += 1;
    return count <= times ? Promise.reject(error) : Promise.resolve('done');
  };
  return { call, count: () => count };
}

describe('withRetry', () => {
  const retry = { attempts: 3, pause: 0, isWorthIt: isUnreachable };

  it('tries again when Ductape could not be reached', async () => {
    await expect(withRetry(failing(2, offline).call, retry)).resolves.toBe('done');
  });

  it('gives up after the last attempt', async () => {
    const { call, count } = failing(9, offline);

    await expect(withRetry(call, retry)).rejects.toBe(offline);
    expect(count()).toBe(3);
  });

  it('never repeats a call that Ductape refused', async () => {
    const { call, count } = failing(9, refused);

    await expect(withRetry(call, retry)).rejects.toBe(refused);
    expect(count()).toBe(1);
  });
});
