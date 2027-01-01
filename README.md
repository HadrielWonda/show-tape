# ShowTape

**ShowTape is a demo website for [Ductape](https://www.ductape.app/): a small online shop that sells blank cassette tapes, with Ductape doing the work behind the counter.** Use it to show people what Ductape can do, live, without showing them code.

![The welcome page: "See Ductape run a shop", with a list of live demos to play](docs/images/welcome.png)

There are two things to show:

- **The shop.** Buy a tape and watch the order turn paid. The page says what Ductape did for that order.
- **Eleven live demos.** Each one is a problem a business has, with a Play button. The steps appear as they happen.

The Ductape calls are real. The payment and email companies are stand-ins on your computer, so no money moves and no mail is sent.

## Start it

You need Node 22, a Ductape workspace, and accounts on a few free cloud services. [docs/BYO-KEYS.md](docs/BYO-KEYS.md) lists them, with the page each key comes from.

```sh
npm install
cp .env.example .env.local      # then fill in your keys; this file is never committed
npm run demo
```

Open http://127.0.0.1:3100. The first start sets up your workspace and builds the site, so do it before the meeting, not in it. Ctrl+C stops everything.

The Ductape, Postgres and Redis keys are required. A demo whose key is missing says so on the page, and the others still work.

## Show it in five minutes

1. **Welcome page:** "This is a small shop. Ductape runs what you don't see."
2. **Buy a tape:** press Buy twice, quickly. There is one order and one payment. Read out "Behind the counter".
3. **A1, ten people want the last five tapes:** five get one, and none is sold twice.
4. **A5, read what a customer wrote:** ask someone in the room to type a message.
5. **B1, an order fails halfway:** both payments are given back by themselves.
6. **B2, the email provider goes down:** the receipt still arrives. This one takes about 12 seconds.

## What each demo shows

| Track | The situation | Ductape feature |
|---|---|---|
| A1 | Ten people want the last five tapes | Databases |
| A2 | The packing desk hears about every order | Events |
| A3 | Suggest the next tape | Graphs |
| A4 | Find a tape by mood | Vector search |
| A5 | Read what a customer wrote | AI models |
| A6 | Spot a forged sign-in | Sessions |
| A7 | File a receipt | Storage |
| B1 | An order fails halfway | Features with rollback |
| B2 | The email provider goes down | Jobs with retries |
| B3 | Share the work between two providers | Weighted quotas |
| B4 | One customer hits checkout ten times | Rate limits |

A demo never shows a success that did not happen: each checks its result, and says so on the page when it is wrong.

## For engineers: the tests behind it

ShowTape is also a test of Ductape's features through both SDKs, TypeScript and C#, and the CLI. The demos use only calls that passed those tests, and the setup code is shared.

- **Results:** [docs/REPORT.md](docs/REPORT.md), or "Test results, for engineers" at the bottom of the site. They were measured on `@ductape/sdk` 0.7.4, `Ductape.Sdk` 0.2.5 and `@ductape/cli` 0.7.0.
- **Bugs found:** filed on [Ductape-LLC/ductape-emails](https://github.com/Ductape-LLC/ductape-emails/issues), each with a way to reproduce it.
- **Work tracker and shared UI pieces:** [docs/CLI-TESTS.md](docs/CLI-TESTS.md) says what was tested, what was found and how to run it.
- **NestJS, React and Vue packages:** [docs/FRAMEWORK-TESTS.md](docs/FRAMEWORK-TESTS.md) says the same for these.
- **Plan and decisions:** [docs/PLAN.md](docs/PLAN.md).

### Still to do

- The MCP tests with two coding agents. `npm run mcp-test` sets up their folders, and [docs/MCP-TEST.md](docs/MCP-TEST.md) says how to run and mark them.
- The features listed under Phase 6 in [docs/PLAN.md](docs/PLAN.md), such as Deploy, database migrations and browser analytics.
- A release that rolls back (E15), blocked by [#54](https://github.com/Ductape-LLC/ductape-emails/issues/54).
- Signals, fallbacks, models, agents, imports and triggers through the .NET SDK.
- Running the experiments again when a fix ships.

### Where things are

```
web/            the website: welcome page, shop, test results (Next.js)
demo/           the live demos, and the command that starts everything
mcp-test/       the briefs and setup for testing coding agents on Ductape's MCP server
mocks/          stand-in Paystack, Stripe, email and SMS providers that can be told to fail
experiments/    the TypeScript and CLI tests, one folder per phase
dotnet/         the C# payments code, its tests and the C# experiments
ts/             shared TypeScript code: settings, clients, setup scripts, test harness
tools/          the generators for the report and the coverage list
docs/           the report, the plan and the results
```

To add a demo, copy a file in `demo/src/demos`, add it to `demo/src/cli/run-demos.ts`, and describe it in `web/src/demos/tracks.ts`.

### Commands

```sh
npm run webhooks -w @showtape/p2-commerce                                     # one TypeScript experiment
npm run agents -w @showtape/p6-work                                           # the work tracker, through the CLI
npm run pieces -w @showtape/p6-ui                                             # shared UI pieces, through the CLI
npm run imports -w @showtape/p6-tools                                         # Postman and .env imports (also: marketplace, generate, apply)
npm run nestjs -w @showtape/p6-frameworks                                     # the NestJS package (also: react, vue)
dotnet run --project dotnet/experiments/ShowTape.Experiments -- P2-payments   # one C# experiment (.NET 10)
npm run report                                                                # rebuild docs/REPORT.md
npm run lint && npm run typecheck && npm test                                 # checks
dotnet test dotnet/ShowTape.slnx                                              # C# checks
```

Stop the demo before running an experiment, because both use the same ports.
