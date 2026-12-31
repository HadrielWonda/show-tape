import { describe, expect, it } from 'vitest';
import type { ReportInputs } from './inputs.js';
import { renderReport } from './render-report.js';

const INPUTS: ReportInputs = {
  reports: [
    {
      id: 'E11',
      title: 'Jobs',
      sdk: 'typescript',
      sdkVersion: '0.7.4',
      withheld: 1,
      checks: [
        { name: 'runs once', operations: ['jobs.get'], verdict: 'pass', evidence: '' },
        { name: 'retries', operations: ['jobs.retry'], verdict: 'fail', evidence: '' },
      ],
    },
  ],
  operations: [
    { capability: 'jobs', operation: 'get' },
    { capability: 'jobs', operation: 'pause' },
  ],
  issues: [{ number: 7, severity: 'high', sdk: 'both', title: 'Loses data' }],
};

describe('renderReport', () => {
  const report = renderReport(INPUTS);

  it('counts withheld checks as failures, so a withheld one never looks like a clean run', () => {
    expect(report).toContain('| TypeScript | 0.7.4 | 1 | 2 | 0 |');
    expect(report).toContain('| E11 | Jobs | [1 of 3](results/E11.typescript.json) | not run | not run |');
  });

  it('links issues under their severity', () => {
    expect(report).toMatch(/### High[^#]*\[#7\]\(https:\/\/[^)]*\/7\) \| both \| Loses data/);
  });

  it('counts an operation as covered only when a check calls it', () => {
    expect(report).toContain('| jobs | 1 | 2 |');
  });
});
