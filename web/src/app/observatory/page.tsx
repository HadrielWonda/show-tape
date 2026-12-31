import type { Metadata } from 'next';
import Link from 'next/link';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import {
  groupByExperiment,
  readReports,
  tally,
  type Experiment,
  type Report,
  type Verdict,
} from '../../results/results';
import './observatory.css';

export const metadata: Metadata = { title: 'Observatory, ShowTape' };
export const dynamic = 'force-dynamic';

const RESULTS = join(process.cwd(), '..', 'docs', 'results');
const SDKS = [
  { key: 'typescript', name: 'TypeScript' },
  { key: 'dotnet', name: '.NET' },
  { key: 'cli', name: 'CLI' },
] as const;
const MARKS: Readonly<Record<Verdict, { sign: string; word: string }>> = {
  pass: { sign: '✓', word: 'Pass' },
  fail: { sign: '✕', word: 'Fail' },
  blocked: { sign: '–', word: 'Blocked' },
};

interface ObservatoryProps {
  readonly searchParams: Promise<{ readonly show?: string }>;
}

/** Every measured claim about Ductape, by experiment and SDK. */
export default async function ObservatoryPage({ searchParams }: ObservatoryProps): Promise<ReactElement> {
  const isFailing = (await searchParams).show === 'failing';
  const reports = await readReports(RESULTS);
  const all = tally(reports);
  const measured = all.total + all.withheld;
  const experiments = groupByExperiment(reports).filter((one) => !isFailing || hasFailure(one));
  return (
    <main className="observatory">
      <h1>What holds up in Ductape</h1>
      <p className="lead">
        {all.pass} of {measured} checks pass across both SDKs and the CLI. {all.fail} fail and {all.blocked}{' '}
        could not be tested.
        {all.withheld > 0
          ? ` ${String(all.withheld)} more failed and are kept for a private report to Ductape, because they are security problems.`
          : ''}
      </p>
      <dl className="tiles">
        {SDKS.map(({ key, name }) => (
          <Tile key={key} name={name} reports={reports.filter((report) => report.sdk === key)} />
        ))}
      </dl>
      <nav className="filter" aria-label="Which experiments">
        <Link href="/observatory" aria-current={isFailing ? undefined : 'page'}>
          All
        </Link>
        <Link href="/observatory?show=failing" aria-current={isFailing ? 'page' : undefined}>
          With failures
        </Link>
        <ul className="key">
          {Object.entries(MARKS).map(([verdict, { sign, word }]) => (
            <li key={verdict}>
              <i className={`pip pip-${verdict}`}>{sign}</i> {word}
            </li>
          ))}
        </ul>
      </nav>
      <div className="experiments">
        {experiments.map((experiment) => (
          <ExperimentRow key={experiment.id} experiment={experiment} />
        ))}
      </div>
    </main>
  );
}

function Tile({
  name,
  reports,
}: {
  readonly name: string;
  readonly reports: readonly Report[];
}): ReactElement {
  const { pass, total, withheld } = tally(reports);
  return (
    <div>
      <dt>
        {name} <span>{reports[0]?.sdkVersion}</span>
      </dt>
      <dd>
        {pass}
        <span> of {total + withheld} pass</span>
      </dd>
    </div>
  );
}

function ExperimentRow({ experiment }: { readonly experiment: Experiment }): ReactElement {
  return (
    <details>
      <summary>
        <span className="experiment-id">{experiment.id}</span>
        <span className="experiment-title">{experiment.title}</span>
        {SDKS.map(({ key, name }) => (
          <Pips key={key} name={name} report={experiment.runs[key]} />
        ))}
      </summary>
      {SDKS.map(({ key, name }) => (
        <CheckTable key={key} name={name} report={experiment.runs[key]} />
      ))}
    </details>
  );
}

function Pips({
  name,
  report,
}: {
  readonly name: string;
  readonly report: Report | undefined;
}): ReactElement {
  if (!report) return <span className="pips none">{name}: not run</span>;
  const { pass, total, withheld } = tally([report]);
  return (
    <span className="pips">
      <span className="pips-name">
        {name} {pass}/{total + withheld}
        {withheld > 0 ? `, ${String(withheld)} withheld` : ''}
      </span>
      {report.checks.map((check) => (
        <i
          key={check.name}
          className={`pip pip-${check.verdict}`}
          title={`${MARKS[check.verdict].word}: ${check.name}`}
        >
          {MARKS[check.verdict].sign}
        </i>
      ))}
    </span>
  );
}

function CheckTable({
  name,
  report,
}: {
  readonly name: string;
  readonly report: Report | undefined;
}): ReactElement | null {
  if (!report) return null;
  return (
    <table>
      <caption>
        {name} {report.sdkVersion}, run {report.ranAt.slice(0, 10)}
        {report.withheld ? `, ${String(report.withheld)} failed and withheld` : ''}
      </caption>
      <tbody>
        {report.checks.map((check) => (
          <tr key={check.name}>
            <td>
              <i className={`pip pip-${check.verdict}`}>{MARKS[check.verdict].sign}</i>{' '}
              {MARKS[check.verdict].word}
            </td>
            <th scope="row">{check.name}</th>
            <td className="evidence">{check.evidence}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function hasFailure(experiment: Experiment): boolean {
  return Object.values(experiment.runs).some(
    (run) => (run.withheld ?? 0) > 0 || run.checks.some((check) => check.verdict === 'fail'),
  );
}
