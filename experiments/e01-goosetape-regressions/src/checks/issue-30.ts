import { spawnSync } from 'node:child_process';
import { outcome, type RegressionCheck } from '../regression-check.js';

export const issue30: RegressionCheck = {
  issue: 30,
  title: 'ductape login --browser crashes on Windows (spawn start ENOENT)',
  passWhen: 'on Windows, browser login opens the browser (or prints the URL) without crashing',
  run() {
    if (process.platform !== 'win32') {
      return Promise.resolve({
        verdict: 'inconclusive',
        evidence: ['not Windows: this crash only happens on win32'],
      });
    }
    const version = spawnSync('ductape', ['--version'], { encoding: 'utf8', shell: true }).stdout.trim();
    // The crash happens before any callback listener is useful, so this never changes the stored session.
    // A fixed CLI would wait for the browser; the timeout ends it, and no crash means fixed.
    const login = spawnSync('ductape', ['login', '--browser', 'github', '--skip-workspace-select'], {
      encoding: 'utf8',
      shell: true,
      timeout: 15_000,
      env: { ...process.env, NODE_OPTIONS: '' },
    });
    const crashed = `${login.stdout}${login.stderr}`.includes('spawn start ENOENT');
    return Promise.resolve(
      outcome(!crashed, [
        `@ductape/cli ${version}, ${process.platform}, Node ${process.version}`,
        crashed ? 'crashed: Error: spawn start ENOENT (syscall spawn start)' : 'no crash within 15 s',
      ]),
    );
  },
};
