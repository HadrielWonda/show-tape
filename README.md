# ShowTape

ShowTape is a stress test of [Ductape](https://www.ductape.app/). It aims to exercise every Ductape capability through both official SDKs, TypeScript and C#, and to report what holds up and what doesn't. It follows [GooseTape](https://github.com/HadrielWonda/GooseTape), which tested one workflow in depth. ShowTape aims for the whole surface.

Every claim is measured before it is filed. Bugs go to [Ductape-LLC/ductape-emails](https://github.com/Ductape-LLC/ductape-emails/issues) with a reproduction. The plan, the decisions behind it and every finding so far are in [docs/PLAN.md](docs/PLAN.md).

## Status

**Phase 0 (foundation and inventory) is done.** It was measured against `@ductape/sdk` 0.7.4, `Ductape.Sdk` 0.2.5 and `@ductape/cli` 0.7.0 on 2026-12-24.

| Piece | State |
|---|---|
| Monorepo, lint rules for the coding standard, tests at 90%+ coverage | done |
| Inventory of both SDKs: 3,426 TypeScript and 3,130 .NET public methods, merged into [a coverage matrix](docs/coverage/MATRIX.md) | done |
| [E01](docs/regressions/E01-goosetape-regressions.md): GooseTape issues #27 to #33 re-run on 0.7.4 | all 7 still reproduce |
| Neon Postgres as a Ductape database, one database per environment | works |
| Upstash Redis as the Ductape cache and job queue | works |
| CloudAMQP RabbitMQ as the event broker | works, but environments are not isolated ([#42](https://github.com/Ductape-LLC/ductape-emails/issues/42)) |
| Upstash Redis as the event broker | blocked: no TLS ([#34](https://github.com/Ductape-LLC/ductape-emails/issues/34)) |

Next is Phase 1: sessions, secrets, databases, APIs, events and features, built in both SDKs.

## Issues filed so far

| Issue | What |
|---|---|
| [#34](https://github.com/Ductape-LLC/ductape-emails/issues/34) | The Redis event broker has no TLS, and a failed connection crashes the process |
| [#35](https://github.com/Ductape-LLC/ductape-emails/issues/35) | `events.create` rewrites the caller's config, so stg and prd end up using the dev secret |
| [#36](https://github.com/Ductape-LLC/ductape-emails/issues/36) | `databases.testConnection` always reports `connected: false` |
| [#37](https://github.com/Ductape-LLC/ductape-emails/issues/37) | `feature.execute` ignores the client's `product` and `env` |
| [#38](https://github.com/Ductape-LLC/ductape-emails/issues/38) | `monitor()` fails if any SDK call came first |
| [#39](https://github.com/Ductape-LLC/ductape-emails/issues/39) | Server validation disagrees with the SDK types |
| [#40](https://github.com/Ductape-LLC/ductape-emails/issues/40) | Docs: portable functions, README examples, contradictions, stale pages |
| [#41](https://github.com/Ductape-LLC/ductape-emails/issues/41) | `events.testConnection` never decrypts the broker config; `topics.create` drops reused names |
| [#42](https://github.com/Ductape-LLC/ductape-emails/issues/42) | RabbitMQ queues are not scoped by environment; a `connect()` race crashes the process |

GooseTape's [#27](https://github.com/Ductape-LLC/ductape-emails/issues/27), [#28](https://github.com/Ductape-LLC/ductape-emails/issues/28), [#29](https://github.com/Ductape-LLC/ductape-emails/issues/29), [#30](https://github.com/Ductape-LLC/ductape-emails/issues/30), [#31](https://github.com/Ductape-LLC/ductape-emails/issues/31), [#32](https://github.com/Ductape-LLC/ductape-emails/issues/32), [#33](https://github.com/Ductape-LLC/ductape-emails/issues/33) all have new 0.7.4 evidence in their comments.

## Layout

```
ts/platform/            shared TypeScript plumbing: validated config, Ductape and Redis clients, setup scripts
tools/inventory/        reads both SDKs' public surface and builds the coverage matrix
dotnet/                 .NET solution: the reflection inventory (C# experiments come in Phase 1)
experiments/            one folder per experiment (e01-goosetape-regressions so far)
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
```

Checks: `npm run lint`, `npm run typecheck`, `npm run test:coverage`, `dotnet build dotnet/ShowTape.slnx`.

All infrastructure runs on free tiers (Neon, Upstash, CloudAMQP, Cloudinary, Neo4j Aura). Payment, email and SMS providers will be controllable mock servers, so the project runs without real provider accounts.
