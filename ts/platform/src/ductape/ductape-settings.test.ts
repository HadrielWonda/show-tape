import { describe, expect, it } from 'vitest';
import { readDuctapeSettings } from './ductape-settings.js';

const COMPLETE = {
  DUCTAPE_ACCESS_KEY: 'fake-access-key',
  DUCTAPE_WORKSPACE: 'workspace-id',
  DUCTAPE_PUBLISHABLE_KEY: 'fake-publishable-key',
  DUCTAPE_PRODUCT: 'workspace:product',
  DUCTAPE_ENV: 'dev',
};

describe('readDuctapeSettings', () => {
  it('maps every variable to its setting', () => {
    expect(readDuctapeSettings(COMPLETE)).toEqual({
      accessKey: 'fake-access-key',
      workspaceId: 'workspace-id',
      publishableKey: 'fake-publishable-key',
      product: 'workspace:product',
      env: 'dev',
    });
  });

  it('fails naming the missing variables', () => {
    const read = (): unknown => readDuctapeSettings({ ...COMPLETE, DUCTAPE_PRODUCT: '', DUCTAPE_ENV: '' });

    expect(read).toThrow('set DUCTAPE_PRODUCT, DUCTAPE_ENV in .env.local');
  });
});
