import { openClient, setup, target } from '@showtape/experiment-support';

/**
 * The shop's server, in a process of its own: the SDK refuses to run where it sees a browser page.
 *
 *     tsx src/browser/server.ts sign-in <customer>     prints a session for the browser
 *     tsx src/browser/server.ts count <order>          prints how many such orders are stored
 */
const SESSION = 'showtape_customer';
const [, , command, id = ''] = process.argv;
const client = openClient();
const answer = await setup(async () => (command === 'sign-in' ? signIn() : count()));
process.stdout.write(`answer:${answer}\n`, () => process.exit(0));

async function signIn(): Promise<string> {
  const data = { customerId: id, email: `${id}@example.com` };
  const { token } = await client.sessions.start({ ...target, tag: SESSION, data });
  return token.startsWith(`${SESSION}:`) ? token : `${SESSION}:${token}`;
}

async function count(): Promise<string> {
  const from = { database: 'showtape_postgres', table: 'showtape_e13_orders' } as const;
  const { data } = await client.databases.query({ ...target, ...from, where: { id } });
  return String(data.length);
}
