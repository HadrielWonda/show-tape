import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { outcome, type RegressionCheck } from '../regression-check.js';

const PROBE = fileURLToPath(new URL('../../probe/esm-default-export.ts', import.meta.url));

/** Compiles the probe and returns its diagnostics as `file(line): TSxxxx message`. */
function compileProbe(skipLibCheck: boolean): string[] {
  const program = ts.createProgram([PROBE], {
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    target: ts.ScriptTarget.ES2022,
    strict: true,
    noEmit: true,
    esModuleInterop: true,
    skipLibCheck,
  });
  return ts.getPreEmitDiagnostics(program).map((diagnostic) => {
    const file = diagnostic.file?.fileName.split('/').slice(-2).join('/') ?? '';
    const line = diagnostic.file?.getLineAndCharacterOfPosition(diagnostic.start ?? 0).line ?? -1;
    return `${file}(${String(line + 1)}): TS${String(diagnostic.code)} ${ts.flattenDiagnosticMessageText(diagnostic.messageText, ' ')}`;
  });
}

export const issue27: RegressionCheck = {
  issue: 27,
  title: 'ESM type entry resolves the default export to any',
  passWhen:
    'dist/index.d.mts has no errors, and assigning the client to a number is a type error under skipLibCheck',
  run() {
    const strict = compileProbe(false);
    const lenient = compileProbe(true);
    const typingErrors = strict.filter((line) => line.includes('index.d.mts'));
    const clientIsTyped = lenient.some((line) => line.includes('esm-default-export.ts'));
    return Promise.resolve(
      outcome(typingErrors.length === 0 && clientIsTyped, [
        `skipLibCheck false: ${String(typingErrors.length)} error(s) in index.d.mts${typingErrors.length > 0 ? `: ${typingErrors.join(' | ')}` : ''}`,
        `skipLibCheck true: \`const notANumber: number = client\` ${clientIsTyped ? 'is a type error (client is typed)' : 'compiles cleanly (client is any)'}`,
      ]),
    );
  },
};
