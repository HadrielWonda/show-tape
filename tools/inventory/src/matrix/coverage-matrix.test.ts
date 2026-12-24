import { describe, expect, it } from 'vitest';
import type { PublicMethod } from '../surface/public-method.js';
import type { SdkSurface } from '../surface/sdk-surface.js';
import { buildCoverageMatrix } from './coverage-matrix.js';
import { renderMatrixMarkdown } from './matrix-markdown.js';
import { summariseByCapability } from './matrix-summary.js';

const method = (namespace: string, typeName: string, methodName: string): PublicMethod => ({
  namespace,
  typeName,
  methodName,
  signature: '()',
});

const typescript: SdkSurface = {
  sdk: 'typescript',
  package: '@ductape/sdk',
  version: '0.7.4',
  methods: [
    method('features', 'FeaturesService', 'resume'),
    method('features', 'FeaturesService', 'replayFromStep'),
    method('utils', 'Helpers', 'internalOnly'),
  ],
};

const dotnet: SdkSurface = {
  sdk: 'dotnet',
  package: 'Ductape.Sdk',
  version: '0.2.5',
  methods: [
    method('Ductape.Sdk.Features', 'FeatureService', 'ResumeAsync'),
    method('Ductape.Sdk.Features', 'IFeatureLocalExecutor', 'Resume'),
    method('Ductape.Sdk.Deploy', 'DeployService', 'PlanAsync'),
  ],
};

describe('buildCoverageMatrix', () => {
  const rows = buildCoverageMatrix(typescript, dotnet);

  it('matches the same operation across SDKs and lists every location', () => {
    const resume = rows.find((row) => row.operation === 'resume');
    expect(resume?.typescript).toEqual({
      exposed: true,
      locations: ['FeaturesService.resume'],
      result: 'untested',
    });
    expect(resume?.dotnet.locations).toEqual(['FeatureService.ResumeAsync', 'IFeatureLocalExecutor.Resume']);
  });

  it('marks an operation missing from one SDK as not exposed there', () => {
    const replayFromStep = rows.find((row) => row.operation === 'replayFromStep');
    expect(replayFromStep?.dotnet).toEqual({ exposed: false, locations: [], result: 'not-exposed' });
  });

  it('leaves internal plumbing out and sorts rows', () => {
    expect(rows.map((row) => `${row.capability}.${row.operation}`)).toEqual([
      'deploy.plan',
      'features.replayFromStep',
      'features.resume',
    ]);
  });

  it('summarises each capability, including empty ones', () => {
    const summary = summariseByCapability(rows);
    expect(summary.find((entry) => entry.capability === 'features')).toEqual({
      capability: 'features',
      operations: 2,
      both: 1,
      typescriptOnly: 1,
      dotnetOnly: 0,
    });
    expect(summary.find((entry) => entry.capability === 'storage')?.operations).toBe(0);
    expect(summary.some((entry) => entry.capability === 'internal')).toBe(false);
  });

  it('renders a Markdown summary naming both package versions', () => {
    const markdown = renderMatrixMarkdown(rows, [typescript, dotnet]);
    expect(markdown).toContain('`@ductape/sdk` 0.7.4 and `Ductape.Sdk` 0.2.5');
    expect(markdown).toContain('| features | 2 | 1 | 1 | 0 |');
  });
});
