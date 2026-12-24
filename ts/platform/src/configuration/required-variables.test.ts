import { describe, expect, it } from 'vitest';
import { readRequiredVariables } from './required-variables.js';

describe('readRequiredVariables', () => {
  it('returns every value, trimmed', () => {
    const values = readRequiredVariables(['ALPHA', 'BETA'], 'Test', { ALPHA: ' one ', BETA: 'two' });

    expect(values).toEqual({ ALPHA: 'one', BETA: 'two' });
  });

  it('names every missing or blank variable in one error', () => {
    const read = (): unknown => readRequiredVariables(['ALPHA', 'BETA', 'GAMMA'], 'Test', { BETA: '   ' });

    expect(read).toThrow('Test is not configured: set ALPHA, BETA, GAMMA in .env.local (see .env.example).');
  });

  it('reads process.env by default', () => {
    process.env.SHOWTAPE_TEST_VARIABLE = 'from-process';

    expect(readRequiredVariables(['SHOWTAPE_TEST_VARIABLE'], 'Test').SHOWTAPE_TEST_VARIABLE).toBe(
      'from-process',
    );
    delete process.env.SHOWTAPE_TEST_VARIABLE;
  });
});
