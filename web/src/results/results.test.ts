import { expect, it } from 'vitest';
import { groupByExperiment, tally, type Report } from './results';

const report = (id: string, sdk: Report['sdk'], verdicts: Report['checks'][number]['verdict'][]): Report => ({
  id,
  title: `${id} ${sdk}`,
  sdk,
  sdkVersion: '1.0.0',
  ranAt: '2026-12-25T00:00:00Z',
  checks: verdicts.map((verdict) => ({ name: verdict, verdict, evidence: '' })),
});

it('puts both SDKs of an experiment together, in number order', () => {
  const grouped = groupByExperiment([
    report('E11', 'dotnet', []),
    report('E2', 'typescript', []),
    report('E11', 'typescript', []),
  ]);
  expect(grouped.map((experiment) => experiment.id)).toEqual(['E2', 'E11']);
  expect(grouped[1]?.title).toBe('E11 typescript');
  expect(Object.keys(grouped[1]?.runs ?? {}).sort()).toEqual(['dotnet', 'typescript']);
});

it('counts verdicts and what was withheld', () => {
  const reports = [
    report('A', 'dotnet', ['pass', 'fail']),
    { ...report('B', 'dotnet', ['blocked']), withheld: 2 },
  ];
  expect(tally(reports)).toEqual({ pass: 1, fail: 1, blocked: 1, total: 3, withheld: 2 });
});
