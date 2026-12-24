import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { methodKey } from './method-key.js';

describe('methodKey', () => {
  it.each([
    ['ResumeAsync', 'resume'],
    ['resume', 'resume'],
    ['ReplayFromStep', 'replayFromStep'],
    ['StepDetailAsync', 'stepDetail'],
    ['Async', 'async'],
  ])('normalises %s to %s', (name, expected) => {
    expect(methodKey(name)).toBe(expected);
  });

  it('is idempotent: normalising a key again changes nothing', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^[A-Za-z][A-Za-z0-9]{0,30}$/), (name) => {
        expect(methodKey(methodKey(name))).toBe(methodKey(name));
      }),
    );
  });

  it('matches a C# async method with its TypeScript counterpart', async () => {
    await fc.assert(
      fc.property(fc.stringMatching(/^[a-z][A-Za-z0-9]{0,30}$/), (name) => {
        const csharpName = `${name.charAt(0).toUpperCase()}${name.slice(1)}Async`;
        expect(methodKey(csharpName)).toBe(methodKey(name));
      }),
    );
  });
});
