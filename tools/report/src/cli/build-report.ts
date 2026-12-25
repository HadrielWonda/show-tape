import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { FiledIssue, MatrixOperation, SavedReport } from '../inputs.js';
import { renderReport } from '../render-report.js';

/** Writes docs/REPORT.md. Usage: `npm run report` */
const DOCS = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..', '..', 'docs');
const read = (...path: string[]): unknown => JSON.parse(readFileSync(join(DOCS, ...path), 'utf8'));

const reports = readdirSync(join(DOCS, 'results'))
  .filter((file) => file.endsWith('.json'))
  .map((file) => read('results', file) as SavedReport);
const { rows } = read('coverage', 'matrix.json') as { rows: MatrixOperation[] };
const issues = read('issues.json') as FiledIssue[];
writeFileSync(join(DOCS, 'REPORT.md'), renderReport({ reports, operations: rows, issues }));
console.log(`docs/REPORT.md: ${String(reports.length)} runs, ${String(issues.length)} issues`);
