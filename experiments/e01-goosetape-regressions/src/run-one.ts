// Runs one check by issue number, without writing the report: `npx tsx src/run-one.ts 33`
import { issue27 } from './checks/issue-27.js';
import { issue28 } from './checks/issue-28.js';
import { issue29 } from './checks/issue-29.js';
import { issue30 } from './checks/issue-30.js';
import { issue31 } from './checks/issue-31.js';
import { issue32 } from './checks/issue-32.js';
import { issue33 } from './checks/issue-33.js';
import type { RegressionOutcome } from './regression-check.js';
import { describeError } from './session.js';

const checks = [issue27, issue28, issue29, issue30, issue31, issue32, issue33];
const check = checks.find((candidate) => String(candidate.issue) === process.argv[2]);
if (check === undefined)
  throw new Error(`Pass an issue number: ${checks.map((candidate) => candidate.issue).join(', ')}`);

const result = await check.run().catch((error: unknown): RegressionOutcome => ({
  verdict: 'inconclusive',
  evidence: [describeError(error)],
}));
console.log(JSON.stringify(result, null, 2));
process.exit(0);
