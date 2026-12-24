import { describe, expect, it } from 'vitest';
import { capabilityOf } from './capability.js';

describe('capabilityOf', () => {
  it.each([
    ['features/types', 'features'],
    ['workflows', 'features'],
    ['brokers/utils/providers', 'events'],
    ['database', 'databases'],
    ['graph', 'graphs'],
    ['vector/adapters', 'vectors'],
    ['apps/validators', 'actions'],
    ['resilience', 'resilience'],
  ])('maps the TypeScript folder %s to %s', (namespace, expected) => {
    expect(capabilityOf(namespace)).toBe(expected);
  });

  it.each([
    ['Ductape.Sdk.Features', 'features'],
    ['Ductape.Sdk.Features.Executor', 'features'],
    ['Ductape.Sdk.Database.Adapters', 'databases'],
    ['Ductape.Sdk.Brokers', 'events'],
    ['Ductape.Sdk.Warehouse.Types', 'warehouse'],
  ])('maps the .NET namespace %s to %s', (namespace, expected) => {
    expect(capabilityOf(namespace)).toBe(expected);
  });

  it.each(['Ductape.Sdk', 'Ductape.Sdk.Http', '(root)', 'utils', 'parsers', ''])(
    'treats %s as internal plumbing',
    (namespace) => {
      expect(capabilityOf(namespace)).toBe('internal');
    },
  );
});
