# Tests of the NestJS, React and Vue packages

Ductape publishes a package for each of these frameworks. The tests build a small shop with each one and run it against Ductape Cloud. They were measured on 2027-01-01. The numbers are in [REPORT.md](REPORT.md), and every check's evidence is in [results](results).

| Experiment | Package | Command | Result |
|---|---|---|---|
| `P6-nestjs` | `@ductape/nestjs` 0.3.2 | `npm run nestjs -w @showtape/p6-frameworks` | 9 of 11 |
| `P6-react` | `@ductape/react` 0.1.0 | `npm run react -w @showtape/p6-frameworks` | 5 of 7 |
| `P6-vue` | `@ductape/vue` 0.0.3 | `npm run vue -w @showtape/p6-frameworks` | 5 of 8 |

Each takes about 2 to 6 minutes, depending on the connection. Fill in `.env.local` first ([BYO-KEYS.md](BYO-KEYS.md)), and run `npm run demo` once, which registers the mock Paystack app, then stop it. Run the tests one at a time: on a slow connection, running them together makes the rate limit check `BLOCKED`.

## NestJS

**What works:** actions, events, sessions and quotas on a controller's routes; rate limits; handles for a database and a cache; receiving events in a service; choosing an environment for each controller, also with ten requests to two environments at once.

**What doesn't** ([#72](https://github.com/Ductape-LLC/ductape-emails/issues/72)): `@Api` and `@Events.Produce` on the methods of a service do nothing, although the docs show them there. The caller gets its own input back with status 201, so a payment looks successful and nobody is charged.

**When you build with it**

- Put these decorators on controller routes only. In a service, use `ductape.sdk` from `@InjectContext()`.
- `@Session.Verify` doesn't refuse a request. For a wrong token the route answers 201 with `{"valid":false}`, so check `valid` yourself.

## React

**What works:** queries, error messages, inserts, drawing on the server, and subscriptions.

**What doesn't** ([#73](https://github.com/Ductape-LLC/ductape-emails/issues/73))

- After a customer signs in, a query that already ran isn't run again. Put the customer's id in the query key.
- When the key changes, a slow answer for the old key can replace the new one.

## Vue

**What works:** queries, error messages, waiting for sign-in, and drawing on the server.

**What doesn't** ([#73](https://github.com/Ductape-LLC/ductape-emails/issues/73))

- `useDatabaseInsert` drops the session, so a signed-in customer can't save anything. Use `useMutation((client, input) => client.databases.insert(input))`.
- A session set for the whole app is ignored, because the package uses an older client. Pass it with every query.
- A subscription doesn't start if its component is there before the connection.

## How far these tests go

- The React and Vue pages are simulated with happy-dom, not drawn in a real browser.
- Ductape's realtime address answers 404 ([#63](https://github.com/Ductape-LLC/ductape-emails/issues/63)), so subscriptions are tested against a small local stand-in server. That shows what the packages do, not that realtime works on Ductape Cloud.
- Each package is tested on the features a shop needs. Features, jobs, agents and storage through these packages are not tested.
