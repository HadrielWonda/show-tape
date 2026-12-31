import { defineConfig } from 'vitest/config';

// Windows: started from a `c:\` working directory, the workers load vitest from
// `file:///c:/...` while test files import it from `file:///C:/...`. Node treats
// those as two modules, so every file fails with "reading 'config'". Each worker
// therefore upper-cases the drive letter of every module URL it resolves.
// `registerHooks` needs Node 22.15; older versions skip the fix.
const upperCaseDriveLetter = `
import module from 'node:module';
module.registerHooks?.({
  resolve(specifier, context, nextResolve) {
    const resolved = nextResolve(specifier, context);
    const url = resolved.url.replace(/^file:\\/\\/\\/[a-z]:/, (drive) =>
      drive.slice(0, -2) + drive.slice(-2).toUpperCase());
    return { ...resolved, url };
  },
});
`;

export default defineConfig({
  test: {
    include: [
      'ts/**/*.test.ts',
      'tools/**/*.test.ts',
      'mocks/**/*.test.ts',
      'experiments/**/*.test.ts',
      'web/src/**/*.test.ts',
      'demo/src/**/*.test.ts',
      'mcp-test/src/**/*.test.ts',
    ],
    execArgv: ['--import', `data:text/javascript,${encodeURIComponent(upperCaseDriveLetter)}`],
    coverage: {
      provider: 'v8',
      include: ['ts/*/src/**/*.ts', 'tools/*/src/**/*.ts', 'mocks/src/**/*.ts'],
      exclude: ['**/cli/**', '**/*.test.ts'],
      thresholds: { lines: 90, functions: 90, branches: 90, statements: 90 },
    },
  },
});
