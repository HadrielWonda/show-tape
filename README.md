# ShowTape

ShowTape is a stress test of [Ductape](https://www.ductape.app/). It aims to exercise every Ductape capability through both official SDKs, TypeScript and C#, and to report what holds up and what doesn't. It follows [GooseTape](https://github.com/HadrielWonda/GooseTape), which tested one workflow in depth. ShowTape aims for the whole surface.

Every claim is measured before it is filed. Bugs go to [Ductape-LLC/ductape-emails](https://github.com/Ductape-LLC/ductape-emails/issues) with a reproduction. The plan, the decisions behind it and every finding so far are in [docs/PLAN.md](docs/PLAN.md).

## Status

Phases 0 to 5 have been run against `@ductape/sdk` 0.7.4, `Ductape.Sdk` 0.2.5, `@ductape/client` 0.0.6 and `@ductape/cli` 0.7.0. **[docs/REPORT.md](docs/REPORT.md) has the results, the issues filed and the coverage.**

Still open, as [docs/PLAN.md](docs/PLAN.md) explains:

- the MCP tests, which need a fresh Claude Code session and Codex
- the release feature with rollback (E15), which is blocked by [#54](https://github.com/Ductape-LLC/ductape-emails/issues/54)
- signals, fallbacks, models and agents through the .NET SDK

GooseTape's [#27](https://github.com/Ductape-LLC/ductape-emails/issues/27), [#28](https://github.com/Ductape-LLC/ductape-emails/issues/28), [#29](https://github.com/Ductape-LLC/ductape-emails/issues/29), [#30](https://github.com/Ductape-LLC/ductape-emails/issues/30), [#31](https://github.com/Ductape-LLC/ductape-emails/issues/31), [#32](https://github.com/Ductape-LLC/ductape-emails/issues/32), [#33](https://github.com/Ductape-LLC/ductape-emails/issues/33) all have new 0.7.4 evidence in their comments.

## Layout

```
ts/platform/            shared TypeScript plumbing: validated config, Ductape and Redis clients, setup scripts
tools/                  the coverage matrix (inventory) and the report generator
web/                    the tape shop and the Observatory (Next.js)
mocks/                  mock Paystack, Stripe, email and SMS with injectable faults
dotnet/                 .NET solution: ledger, payments, C# experiments, tests, reflection inventory
experiments/            TypeScript experiments, one folder per phase
docs/                   the plan, the coverage matrix and experiment reports
```

## Running it

You need Node 22, the .NET 10 SDK and a Ductape workspace.

```sh
npm install
cp .env.example .env.local      # fill in your own values; .env.local is git-ignored
npm run setup:product           # dev, stg and prd environments in your Ductape product
npm run setup:resources         # registers Postgres and the brokers, then checks each connection
npm run inventory               # regenerates docs/coverage
npm run regressions             # re-runs E01 and writes docs/regressions
npm run report                  # rebuilds docs/REPORT.md from docs/results
npm run webhooks -w @showtape/p2-commerce                              # one TypeScript experiment
dotnet run --project dotnet/experiments/ShowTape.Experiments -- P2-payments   # one C# experiment
```

Checks: `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `dotnet build dotnet/ShowTape.slnx`.

All infrastructure runs on free tiers (Neon, Upstash, CloudAMQP, Cloudinary, Neo4j Aura). Payment, email and SMS providers will be controllable mock servers, so the project runs without real provider accounts.

To run the shop and the Observatory, start the mocks and the site in two terminals, then open http://127.0.0.1:3100:

```sh
npx tsx --env-file=.env.local mocks/src/cli/start-mocks.ts
npm run web
```

[docs/BYO-KEYS.md](docs/BYO-KEYS.md) says where each key comes from and how to switch from a mock to a real provider.
