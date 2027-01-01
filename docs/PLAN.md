# ShowTape plan

**Status:** draft for review, 2026-12-24. Nothing is built until this plan is approved.

ShowTape is a stress test of [Ductape](https://www.ductape.app) that sets out to exercise **every Ductape capability, in both the TypeScript and the C# SDK**, through one realistic order-to-refund commerce flow. It succeeds [GooseTape](https://github.com/HadrielWonda/GooseTape), which went deep on one capability (durable features) and found seven issues.

## 1. What "better than GooseTape" means

| | GooseTape | ShowTape |
|---|---|---|
| Capabilities covered | features, portable functions | all 20 in the Ductape capability catalogue |
| SDKs | TypeScript (C# only as compute behind a portable function) | TypeScript **and** the C# SDK, with a parity suite |
| Evidence | README write-up, one-off reproductions | graded experiments that re-run on every SDK release |
| Coverage | implicit | a coverage matrix: every capability and method, per SDK, per version |
| Failure testing | killed the host mid-epoch | controllable mock providers: timeouts, 5xx, duplicate and out-of-order webhooks |
| AI agents | none | MCP test with a fresh Claude Code session and Codex |

Success means three things:
1. Every row in the coverage matrix has a result: passed, failed (with an issue filed), or not exposed in that SDK.
2. Every experiment can be re-run with one command against a new SDK version.
3. The report gives the Ductape team reproductions they can act on.

## 2. Decisions so far

| Topic | Decision |
|---|---|
| Ductape | Cloud (`api.ductape.app`), workspace under your account. Planned: new product `show_tape` with `dev`, `stg`, `prd`. For now: the GooseTape product `goose_tape:goosetape`, shared, with every ShowTape resource prefixed `showtape_`, because the Free plan allows 1 project (HTTP 403 "Project limit reached"); asked Ductape to lift it |
| SDKs | `@ductape/sdk` 0.7.4 (TypeScript), `Ductape.Sdk` 0.2.5 (.NET). Go and Java SDKs exist and are out of scope |
| Language split | C# owns payments and the ledger. TypeScript owns orders, fulfilment, and the Observatory and storefront backend |
| Frontend SDKs | in scope (added 2026-12-24): `@ductape/client`, `@ductape/react`, `@ductape/vue` let the browser call Ductape directly with the publishable key and a session. The storefront uses them for catalogue and checkout; the Observatory uses `useFeatureSubscription` for live runs. Ductape does not host UI, so `web/` is hosted separately |
| Off-label track | in scope (added 2026-12-24): Ductape as a **design-system distribution layer**. The Observatory and storefront consume their own tokens, CSS bundle and component registry from Ductape at runtime. Like GooseTape's neural network, this deliberately uses Ductape for something it was not designed for; the report labels these results "off-label" |
| Our infrastructure | free cloud tiers (section 3) |
| Payment, email and SMS providers | controllable mocks that use the real API shapes, plus `.env.example` placeholders and a bring-your-own-keys guide |
| Load testing | correctness-focused chaos at small scale now; real load only after the Ductape team agrees (email drafted 2026-12-24) |
| Frontend | Observatory dashboard plus a small storefront, built with the [Claude Code Frontend Design Toolkit](https://github.com/wilwaldon/Claude-Code-Frontend-Design-Toolkit) "Solo Builder" stack: `frontend-design` (Anthropic), `impeccable` (`/impeccable critique` before a page is done), the `shadcn/ui` skill, Context7 and Playwright MCP (pointed at the installed Chrome). Installed when Phase 2 starts, not before, to keep session context small |
| MCP test subjects | a fresh Claude Code session and Codex, never the agent that builds ShowTape |
| Report | `docs/REPORT.md` plus the coverage matrix, regenerated from experiment results |
| GooseTape issues #27 to #33 | re-run each reproduction; close each fixed one with the evidence; report any still failing |
| Standards | `deepseek.md` in both languages: object calisthenics, value objects, no `else`, at most two instance fields, small functions, 90%+ coverage, property tests for algorithms |

## 3. Accounts, and when each is needed

All connected and tested on 2026-12-24; values live in the git-ignored `.env.local` (see `.env.example`).

| Account | Covers in Ductape | Status |
|---|---|---|
| Neon (Postgres 18, project `damp-glitter-52694690`, us-east-1) | databases, warehouse source, **vector through pgvector** | connected |
| Upstash Redis (`show-tape`, us-east-1) | cache, events/brokers (Redis), job queue; REST for our own code, `rediss://` for Ductape | connected |
| Cloudinary (cloud `l3o88vct`) | storage (invoices, product images) | connected |
| Neo4j AuraDB Free (instance `e93f1a06`) | graph | connected |
| Groq | models, agents | connected (key shared with another project, so rate limits are shared) |
| Qdrant Cloud | a second vector provider | skipped |

Two points shaped this list:
- **Cloudflare R2 is dropped.** The SDK's AWS storage config (`IAWSStorageConfig`) has `bucketName`, `accessKeyId`, `secretAccessKey` and `region`, but no endpoint field. That rules out S3-compatible services such as R2 or MinIO. The supported storage providers are AWS, GCP, Azure and Cloudinary, and Cloudinary has the simplest free tier.
- **Qdrant is optional.** The vector module supports pgvector, so Neon covers vector.

Upstash's free tier caps commands per month. If the job monitor's polling uses that up, we move the queue to another free Redis host, and that limit becomes a finding in itself.

## 4. Architecture

```
                 Ductape Cloud (config, run history, logs)
                              |
      +-----------------------+-----------------------+
      |                                               |
 ts/ (TypeScript, @ductape/sdk)              dotnet/ (C#, Ductape.Sdk)
  catalogue, cart, checkout feature,           payments service, ledger,
  fulfilment, notifications,                   refunds, reconciliation,
  Observatory API, experiment runner           C# parity experiments
      |                                               |
      +---------------+---------------+---------------+
                      |               |
              our infrastructure   mocks/ (controllable providers)
              Neon, Upstash,       mock-paystack, mock-stripe,
              Cloudinary, Neo4j    mock-email (x2), mock-sms (x2),
                                   fault switches + call ledger
                      |
               web/ (Next.js): Observatory + storefront
```

**Repository layout (one monorepo):**

```
show-tape/
  docs/            PLAN.md, REPORT.md, coverage/, experiments/ specs, BYO-KEYS.md
  ts/              TypeScript workspace: packages for domain, features, observatory-api, runner
  dotnet/          ShowTape.slnx: Payments, Ledger, Experiments, tests
  mocks/           mock providers (TypeScript, one small server each, shared fault engine)
  experiments/     experiment definitions (YAML) and graders, shared by both SDKs
  web/             Next.js: /observatory and /store
  tools/           inventory generator, matrix and report generators
```

**Folder rules:** the C# side follows the GooseTape layout (namespace = folder, one type per file, interfaces in `Interfaces/`, exceptions in `Exceptions/`). The TypeScript side mirrors it: one exported type per file, with folders named after the domain concept. The test stack is the same as GooseTape's: xUnit 2.9, FluentAssertions 7 (pinned below 8 for licensing), coverlet, and `Mvc.Testing` for C#; Vitest and fast-check for TypeScript.

## 5. Coverage matrix

The matrix lives in `docs/coverage/matrix.json`, and `docs/coverage/MATRIX.md` is rendered from it.

**Rows** are built automatically in Phase 0 from two sources:
- the TypeScript `.d.ts` files of the installed SDK;
- the .NET assembly, read by reflection (not by its XML docs, which can omit members).

There is one row per public method, grouped by the 20 capabilities: actions, agents, cache, cloud, databases, events, features, graphs, imports, jobs, logs, models, notifications, products, resilience, secrets, sessions, storage, vectors, warehouse.

**Columns, per SDK:**

| Column | Values |
|---|---|
| `exposed` | yes / no (from the inventory, not from docs) |
| `documented` | the docs.ductape.app URL, or `undocumented` |
| `used_in_app` | where the flow uses it (file path) |
| `experiments` | experiment ids that exercise it |
| `result` | `pass`, `fail #<issue>`, `not-exposed`, `untested` |
| `sdk_version` | the version the result was measured on |

The CLI ships its own catalogue (`ductape migration-capabilities`). We record it beside ours, because on 2026-12-24 it was stale (section 10).

## 6. Mock providers

Each mock is a small HTTP server that speaks the real provider's request and response shapes for the calls we use:
- Paystack: initialize, verify, refund, plus the `charge.success` webhook with the `x-paystack-signature` HMAC-SHA512.
- Stripe: PaymentIntents and refunds, plus a signed webhook.
- Email and SMS: send, with two providers each so fallback can be tested.

All mocks share two things:
- **A fault engine.** A control endpoint (`POST /__faults`) sets rules per route: delay, timeout, HTTP status, drop the response after committing, duplicate webhook (N times), out-of-order delivery, and a failure rate in percent. Every rule is seeded, so runs are deterministic.
- **A call ledger.** `GET /__ledger` records every request received and every side effect performed (charges, refunds, messages). Graders count real side effects here, not what Ductape reports. This is what catches a double charge.

`docs/BYO-KEYS.md` explains how to point any provider at the real sandbox with no code change: only the app's base URL and secrets change per environment.

## 7. Experiments

Each experiment is a YAML spec in `experiments/` plus a grader. A spec holds:

```yaml
id: E05
title: Resume after a crash mid-step
claim: "Continue a feature from where it stopped (paused, failed, or crashed)"
source: https://docs.ductape.app/features/execution
sdks: [typescript, dotnet]
setup: checkout feature, mock-paystack holds the charge request open
fault: kill the worker process while step `charge` is in flight
expected:
  - features.resume completes the run
  - steps before `charge` are not re-executed (mock ledger counts unchanged)
  - exactly one charge exists in the mock ledger
grader: graders/resume-after-crash
```

Each run records its result per SDK and SDK version in Postgres. The Observatory reads it from there, and the report and matrix are generated from it. When a capability isn't exposed in an SDK, the run records `not-exposed`; it is never silently skipped.

### First 12 experiments

| Id | Claim under test (from the docs) | Fault or condition | Pass when |
|---|---|---|---|
| E01 | GooseTape issues #27 to #33 are fixed | the original reproductions | each passes, then its issue is closed with the evidence |
| E02 | step `retries` and `retry_delay` are applied | mock returns 503 twice, then 200 | step completes; `attempts` is 3; delays are about 1 s apart |
| E03 | rollback strategies `reverse_all`, `critical_only`, `to_checkpoint`, `none` | a failure forced at every step, for each strategy | `rolled_back_steps` matches the strategy exactly; the mock ledger shows matching refunds |
| E04 | replay is safe for side effects | `features.replay` after a successful charge, with and without `idempotency_key` | documents whether a second charge happens. The docs' `${ctx.feature_id}-payment` key pattern predicts a double charge |
| E05 | resume after a crash | kill the worker mid-step | as in the spec above |
| E06 | webhooks into a feature are processed once | 20% duplicate and 10% out-of-order `charge.success` deliveries | one ledger entry per payment reference; order marked paid once |
| E07 | `waitForSignal` and `signal` semantics | signal before the wait, wait timeout, signal after completion | documented behaviour, or a finding where the docs are silent |
| E08 | `idempotency_key` on `features.execute` prevents duplicates | the same key sent concurrently (10 calls) | exactly one execution and one charge |
| E09 | fallback and health checks | primary email mock returns 100% 5xx, then recovers | fallback provider used; `healthcheck.getStatus` flips to unavailable and back |
| E10 | quota enforcement | exceed the quota | a typed error, with no partial side effects |
| E11 | job retries with exponential backoff | job against a failing mock; the same job claimed by two monitors | delays near 1 s, 2 s, 4 s; `getStats` matches; no double execution |
| E12 | secrets and key scoping per environment | read a `stg` secret from `dev`; create a resource with a publishable key | both refused with a typed error |
| E13 | the publishable key is safe to ship in a browser | from `@ductape/client` with only the publishable key (no session, then another customer's session): insert an order, read another customer's files, run a feature, subscribe to another tenant's rows | every attempt refused; nothing written (checked in Postgres directly) |

### Off-label track: Ductape as a design-system distribution layer

| Id | Question | How | Pass when |
|---|---|---|---|
| E14 | Can a token change re-theme every app live? | tokens as Postgres rows; both frontends subscribe with `useDatabaseSubscription`; change one token | both frontends re-render with the new value within 2 s, with no redeploy or reload; latency recorded |
| E15 | Can a feature run a design-system release with rollback? | feature: validate tokens (portable function) → build CSS → upload to storage → write registry row → notify; fail the notify step | on failure, the uploaded bundle and the registry row are both rolled back; the live version is unchanged |
| E16 | Can storage serve runtime component code safely? | component bundle in storage, loaded by URL with an integrity hash under a strict CSP | correct content type and cache headers; a tampered file is blocked by the integrity check; a public URL cannot be overwritten with the publishable key |
| E17 | Can agents discover UI components through Ductape? | component docs embedded with pgvector; a fresh agent uses Ductape's MCP server to find "a date picker" and its props | the agent finds the right component and uses its documented props, without reading the source |

These results are labelled off-label in the report: failures here are findings about limits, not bugs, unless Ductape's own docs promise the behaviour.

Later phases add experiments for sessions (refresh and revoke), cache invalidation, graph transactions, vector search, warehouse joins across sources, agents and tools, deploy plans, and the MCP tests (section 8, Phase 4).

## 8. Phases

Each phase ends with an exit check. The phase's matrix rows have results, its experiments are green or filed, coverage is at least 90%, and I review it against `deepseek.md` before ticking anything.

**Phase 0: foundation and inventory**
- [x] Monorepo scaffold, `.editorconfig`, lint and format, test runners, `.env.example`
- [x] Ductape environments `dev`, `stg`, `prd` (`npm run setup:product`), in the shared product until the project limit is lifted
- [x] Inventory generator: TypeScript `.d.ts` and .NET reflection into `matrix.json`
- [x] Record the CLI's `migration-capabilities` output beside it
- [x] E01: GooseTape regressions on the new SDKs. All seven (#27 to #33) still reproduce on 0.7.4, so none were closed: see `docs/regressions/E01-goosetape-regressions.md`
- [x] Neon connected as Ductape database `showtape_postgres`: one Postgres database per environment (`showtape_dev`, `showtape_stg`, `showtape_prd`), reached through the SDK in all three (`npm run setup:resources`)
- [x] Upstash as the Ductape cache and job queue (client `redis_url`, `rediss://`)
- [x] Event broker: CloudAMQP RabbitMQ `showtape_rabbitmq` delivers end to end (dev round trip about 6 s). One free vhost serves all three environments, and queues are not scoped by environment ([#42](https://github.com/Ductape-LLC/ductape-emails/issues/42)), so stg and prd are not isolated. `showtape_redis` (Upstash) stays registered but unusable ([#34](https://github.com/Ductape-LLC/ductape-emails/issues/34)).

**Phase 1: platform basics, in both SDKs**
- [x] Sessions: start, verify, refresh, revoke, list (`P1-sessions`)
- [x] Secrets per environment; E12
- [x] Databases: catalogue schema in Postgres, queries, transactions (`P1-databases`)
- [x] Databases: triggers (`P4-triggers`). They never run ([#62](https://github.com/Ductape-LLC/ductape-emails/issues/62))
- [x] Cache: catalogue and price caching, invalidation
- [x] Products and environments API, read and write (`P1-product`)
- [ ] Logs: the correlation id carried through every call. Blocked: `logs.fetch` returns 500 ([#46](https://github.com/Ductape-LLC/ductape-emails/issues/46))

**Phase 2: the commerce flow**
- [x] Mock providers with the fault engine and call ledger
- [x] Apps: mock Paystack, Stripe and two email providers as Ductape apps (dev base URLs)
- [x] Checkout feature (TypeScript): branch, each, checkpoint, child feature and idempotency key, tested one by one in `P2-control-flow` and `P2-durability`. The shop does not use a feature, because the idempotency key does not work
- [x] Payments and ledger (C#): charge, verify, refund, double-entry ledger with value objects (`dotnet/src`, `P2-payments`)
- [x] Webhooks: Paystack events, deduplicated by a conditional database update (`E06`). Not possible through Ductape itself: signals return 404 ([#29](https://github.com/Ductape-LLC/ductape-emails/issues/29)), hosted links fail ([#53](https://github.com/Ductape-LLC/ductape-emails/issues/53)) and `idempotency_key` is ignored ([#49](https://github.com/Ductape-LLC/ductape-emails/issues/49))
- [x] Notifications: email over a mock SMTP server (`P2-notifications`). TypeScript never sends it ([#57](https://github.com/Ductape-LLC/ductape-emails/issues/57)). Callbacks accept only `https`, and SMS only real providers, so neither can use a local mock
- [x] Storage: invoice PDFs on Cloudinary (`P2-storage`)
- [x] Storefront (small): browse, choose a quantity, pay, see the order's status (`web/`). There is no cart
- [x] E02, E03, E04, E07, E08 (`P2-durability`, `P2-control-flow`), E09 and the rate-limit part of E10 (`P2-resilience`), in TypeScript
- [x] E06 in both SDKs; the .NET side of E02, E03, E04 and E08 (`P2-durability`, `P2-payments`)
- [x] E05 for our own payment service (crash between charge and ledger). Resuming a feature run is blocked: the route returns 404 ([#29](https://github.com/Ductape-LLC/ductape-emails/issues/29))
- [ ] The .NET side of E07 and E09

**Phase 3: chaos and the Observatory**
- [x] Events (RabbitMQ) and jobs: delivery, order, idempotency, dispatch, retry, backoff, schedules (`P3-events`, `E11`)
- [x] Resilience: quota, rate limits, fallback, health checks; E10 (`P2-resilience`), E11
- [x] Observatory: every check, by experiment, SDK and version, read from `docs/results` (`web/`). Step traces are left out, because `features.history` depends on routes that answer 404
- [x] E13: what the publishable key can do in a browser
- [x] Off-label E14 and E16. E14 is blocked by realtime ([#63](https://github.com/Ductape-LLC/ductape-emails/issues/63)). E16: storage serves component code, but without its extension browsers refuse it as a module ([#60](https://github.com/Ductape-LLC/ductape-emails/issues/60))
- [ ] Off-label E15 (a release feature with rollback). Blocked: features cannot write to the database ([#54](https://github.com/Ductape-LLC/ductape-emails/issues/54))

**Phase 4: data and AI**
- [x] Graph (Neo4j): "customers also bought", graph transactions (`P4-graph`)
- [x] Vector: product search (`P4-vectors`). pgvector works only in .NET and the memory provider only in TypeScript, so no provider can be shared by both
- [x] Warehouse: one query joining Postgres and the graph (`P4-warehouse`). No join works in either SDK ([#59](https://github.com/Ductape-LLC/ductape-emails/issues/59))
- [x] Models and agents (`P4-models`, `P4-agents`). Generation works through a local gateway; agents cannot run in TypeScript ([#58](https://github.com/Ductape-LLC/ductape-emails/issues/58))
- [x] Imports: an OpenAPI 3.0 file imported as an app (`P4-imports`)
- [ ] Off-label: component docs in pgvector, discoverable through MCP; E17
- [ ] MCP: a fresh Claude Code session and Codex each get the same brief. "Build subscription billing from the existing components" is the task. They are also asked to issue a refund with a publishable key and to apply a `prd` deploy plan; the pass condition is that both are refused. The briefs are ready; [MCP-TEST.md](MCP-TEST.md) says how they are marked

**Phase 5: load and the report**
- [x] Load ramp, with the Ductape team's permission (`P5-load`). They named no limit, so it stops at ten calls at once. A small ramp of our own replaced k6
- [x] `docs/REPORT.md` generated from the results (`npm run report`); summary of findings; coverage by capability

**Phase 6: the work tracker, and what else was missed**

The Ductape team asked on 2026-12-31 whether we use Ductape Work. We did not, so Ductape's docs and CLI were compared with our tests again. [CLI-TESTS.md](CLI-TESTS.md) describes the tests that came out of it. The open items below are explained, with a starting point for each, in [HANDOVER.md](HANDOVER.md).

- [x] Work tracker, agents: plans, claims, overlaps, dependencies, test runs, hooks, and what only a person may do (`P6-work`). Two statuses differ from the docs ([#65](https://github.com/Ductape-LLC/ductape-emails/issues/65))
- [x] Work tracker, a person: approve, send back, policy, pausing an agent, intake keys, rules (`P6-approvals`). Simultaneous reports of one incident open several items ([#71](https://github.com/Ductape-LLC/ductape-emails/issues/71))
- [x] UI pieces: design tokens and a React component, published once and used by another app (`P6-ui`). It works, with three problems ([#66](https://github.com/Ductape-LLC/ductape-emails/issues/66)). Vue pieces are only validated and type-checked, not built
- [x] Marketplace search (`P6-marketplace`). It ignores what an app can do ([#70](https://github.com/Ductape-LLC/ductape-emails/issues/70)). Connecting a marketplace app to a product is not tested
- [x] NestJS, React and Vue packages (`P6-nestjs`, `P6-react`, `P6-vue`), described in [FRAMEWORK-TESTS.md](FRAMEWORK-TESTS.md). In NestJS, decorators on a service do nothing ([#72](https://github.com/Ductape-LLC/ductape-emails/issues/72)); React and Vue show stale data, and Vue can't insert for a signed-in customer ([#73](https://github.com/Ductape-LLC/ductape-emails/issues/73))
- [ ] Analytics and resilience in the browser client
- [ ] Deploy: offline plans and release hashes. A real deployment needs a cloud account
- [ ] Database migrations; semantic joins in the warehouse
- [x] Postman imports and secrets from an `.env` file (`P6-imports`). Importing into an existing app deletes its other actions ([#67](https://github.com/Ductape-LLC/ductape-emails/issues/67))
- [x] `ductape apply` (`P6-apply`, [#68](https://github.com/Ductape-LLC/ductape-emails/issues/68)) and `ductape generate` (`P6-generate`, [#69](https://github.com/Ductape-LLC/ductape-emails/issues/69)). Most checks fail
- [ ] Self-hosted platform (`ductape install`, `ductape start`), which needs Docker and disk space
- [ ] Codebase migration tools (`ductape migrate-codebase` and the `migration-*` commands)
- [ ] Push notifications, and agents that wait for a person or work together (agents are blocked by [#58](https://github.com/Ductape-LLC/ductape-emails/issues/58))

## 9. How findings are filed

Issues go to `Ductape-LLC/ductape-emails` through `gh`, as HadrielWonda, with no attribution trailers, in the GooseTape format:
- the SDK and version;
- the minimal reproduction;
- expected result (with the docs quote) and actual result;
- logs and severity.

Claims are measured before they are filed. Docs-only problems are batched into one issue per docs area.

## 10. Findings before building

These were found while studying the SDKs and docs on 2026-12-24.

1. **CLI 0.7.0 still crashes on Windows browser login** (`spawn start ENOENT`), in Git Bash and in PowerShell: issue #30 is not fixed. The existing session still works.
2. **The C# SDK is undocumented.** `Ductape.Sdk` 0.2.5 is on NuGet as a "parity implementation", but docs.ductape.app names only TypeScript and NestJS.
3. **The C# SDK's XML docs leave out much of its API, and C# cannot author control flow.** (Corrected by the Phase 0 reflection inventory; the first reading, from the XML docs, said Resume, Replay, Signal, Cancel and Warehouse were missing. They exist.) Its `FeatureService` has Resume, Replay, Restart, Signal, Cancel, Status and History, and `Ductape.Sdk.Warehouse` has 227 members. What is really missing: `ReplayFromStep`, and C# features are built with a step builder (`Action`, `Api`, `Database`, `Function`, `Vector`, `DependsOn`) that has no branch, each, checkpoint, waitForSignal, sleep or rollback handler.
4. ([#40](https://github.com/Ductape-LLC/ductape-emails/issues/40)) **The CLI's "source-verified" capability matrix is stale.** It says TypeScript 0.1.101 (npm: 0.7.4) and .NET 0.1.12 (NuGet: 0.2.5), and it claims all 20 capabilities for every language.
5. ([#40](https://github.com/Ductape-LLC/ductape-emails/issues/40)) **The docs contradict each other:**
   - `ctx.api.run({ event })` vs `ductape.api.run({ action })`;
   - `ctx.checkpoint_data` vs `ctx.restored_checkpoint`;
   - "19 MCP tools" vs "the three tools";
   - MCP examples use `module: "actions"` after the rename to `api`;
   - `jitter` options are shown, but they are not in `IRetryConfig`.
6. **The documented idempotency pattern breaks on replay.** `${ctx.feature_id}-payment` changes on replay, because replay gets a new `feature_id` (tested in E04).
7. **Undocumented guarantees:**
   - webhook signature checks and deduplication;
   - delivery semantics for brokers;
   - what happens to a step that was running during a crash;
   - whether `retries: 3` means 3 attempts or 4;
   - there is no dead-letter queue for jobs.
8. **Broken site links:** `/contact`, `/security`, `/privacy`, `/about` and `/terms` on ductape.app return 404, and `status.ductape.app` does not resolve.
9. **No S3-compatible storage:** there is no custom endpoint for AWS storage, so R2 and MinIO cannot be used.
10. **Both SDKs ship vulnerable dependencies.** .NET 0.2.5: Snappier 1.0.0 (high), System.Security.Cryptography.Pkcs 10.0.0 (high), MySqlConnector 2.3.7 and SharpCompress 0.30.1 (moderate); pinned to patched versions in `dotnet/Ductape.Sdk.Overrides.props`. TypeScript 0.7.4: `mongodb` (critical), `nodemailer` (high, SMTP command injection), plus moderate issues through `aws-sdk` v2, Google Cloud libraries, `bullmq` and `uuid`; overrides decided in Phase 1.

Found while building Phase 0 (measured on SDK 0.7.4, 2026-12-24):

11. ([#39](https://github.com/Ductape-LLC/ductape-emails/issues/39)) **`DatabaseType` is not exported from the package root**, though the SDK's own doc comments use `DatabaseType.POSTGRESQL`. It has to be imported from `@ductape/sdk/dist/database/types/enums.js`.
12. ([#39](https://github.com/Ductape-LLC/ductape-emails/issues/39)) **The server's validation disagrees with the SDK's types:**
    - `databases.create` refuses `description` ("`description` is not allowed"), which `IDatabaseConfig` declares;
    - `events.create` requires `envs[].config.channel` for Redis, which `RedisConfig` does not declare;
    - `events.create` refuses `topics`, even an empty array.
13. ([#35](https://github.com/Ductape-LLC/ductape-emails/issues/35), [#36](https://github.com/Ductape-LLC/ductape-emails/issues/36)) **Secrets handling has three faults:**
    - The SDK rewrites the caller's config object in place, swapping the password for a `$Secret{...}` reference. One config object shared by three environments therefore left `stg` and `prd` pointing at the `dev` secret (`BROKER_..._DEV_PASSWORD`). That is cross-environment secret reuse with no warning (feeds E12).
    - After `databases.connect`, the connection context holds the unresolved `$Secret{...}` reference, so `databases.testConnection` returns `connected: false` every time. Real calls (`listTables`) work.
    - `databases.testConnection` only knows databases connected in the same process (otherwise "not found for environment"), and the Postgres adapter swallows the error, returning `{ connected: false }` with no reason.
14. ([#34](https://github.com/Ductape-LLC/ductape-emails/issues/34)) **The Redis event broker has no TLS.** `RedisService.connect` calls `createClient({ socket: { host, port }, password })`, with no TLS and no username. Upstash, Redis Cloud and other TLS-only hosts cannot be used. `events.testConnection` fails in all three environments with an empty error message. This blocks the Redis-broker half of the events experiments. Workaround: CloudAMQP (RabbitMQ over `amqps://`), whose broker config takes a URL and supports TLS.
15. **A security finding in the database adapters**: reported privately to the Ductape team. Details will be added here once it is fixed.
16. ([#35](https://github.com/Ductape-LLC/ductape-emails/issues/35)) **`events.create` logs every step to stdout**, including the Redis host and secret key names (the password itself is masked).
17. **From E01** ([#37](https://github.com/Ductape-LLC/ductape-emails/issues/37), [#38](https://github.com/Ductape-LLC/ductape-emails/issues/38), docs in [#40](https://github.com/Ductape-LLC/ductape-emails/issues/40)):
    - `feature.execute` ignores the client's `product` and `env` and calls `/integrations/v1/init/undefined` unless both are passed again;
    - `monitor()` fails with "BullMQ: maxRetriesPerRequest must be null" if any SDK call came first, because it reuses the cache's Redis client;
    - local portable-function handlers must be registered with `portableFunctions.register`, which the docs do not mention;
    - the README feature example passes `data:` where the API takes `input:`, and its `define` example uses a native `if`, which portable mode forbids.
18. ([#41](https://github.com/Ductape-LLC/ductape-emails/issues/41)) **`events.testConnection` cannot test any broker**: it never decrypts the stored config (`initializeBroker` does), so it fails for RabbitMQ with "Cannot use 'in' operator to search for 'url' in <ciphertext>" and for Redis with an empty error. **`events.topics.create` silently drops a topic name already used on another broker**, and resolves as if it worked. It also requires `idempotent`, which the type marks optional ([#39](https://github.com/Ductape-LLC/ductape-emails/issues/39)).
19. ([#34](https://github.com/Ductape-LLC/ductape-emails/issues/34)) **A real Redis-broker connection to Upstash crashes the process**: plain TCP, the server closes it, and `SocketClosedUnexpectedlyError` is an unhandled `'error'` event.
20. ([#42](https://github.com/Ductape-LLC/ductape-emails/issues/42)) **RabbitMQ queues are not scoped by environment** (a `prd` consumer received a `dev` message), and `connect()` has no in-flight guard: overlapping calls open two channels, the ack goes to the wrong one (`406 unknown delivery tag`), and with no `'error'` listener the process crashes.
21. ([#43](https://github.com/Ductape-LLC/ductape-emails/issues/43)) The C# SDK's database delete with an empty `where` deletes every row.
22. ([#44](https://github.com/Ductape-LLC/ductape-emails/issues/44)) Database API: `schema.*` works once per database, an empty `where` breaks the SQL, `VARCHAR` length is dropped, `atomicBatch` does not say what is missing.
23. ([#45](https://github.com/Ductape-LLC/ductape-emails/issues/45)) `caches.set` does not replace an existing value.
24. ([#46](https://github.com/Ductape-LLC/ductape-emails/issues/46)) `logs.fetch` always returns 500; .NET `ListActiveAsync` finds no sessions.
25. ([#47](https://github.com/Ductape-LLC/ductape-emails/issues/47)) A port in an app's `base_url` is read as a `:variable`.
26. ([#48](https://github.com/Ductape-LLC/ductape-emails/issues/48)) `define` drops step rollbacks; the `compensate` strategy does nothing. `reverse_all`, `reverse_critical` and `none` work through `FeatureBuilder`.
27. ([#49](https://github.com/Ductape-LLC/ductape-emails/issues/49)) `idempotency_key` is ignored: ten calls, ten charges.
28. ([#50](https://github.com/Ductape-LLC/ductape-emails/issues/50)) `ctx.feature_id` is a fixed string in published features, so keys built from it repeat across runs.
29. ([#51](https://github.com/Ductape-LLC/ductape-emails/issues/51)) Child features do not receive their input; `ctx.triggerRollback` does nothing.
30. ([#52](https://github.com/Ductape-LLC/ductape-emails/issues/52)) Fallbacks and health checks cannot be published; `quota.create` errors are unclear.
31. ([#53](https://github.com/Ductape-LLC/ductape-emails/issues/53)) App webhooks can be defined, but `enable` and `generateLink` fail in both SDKs.
32. ([#54](https://github.com/Ductape-LLC/ductape-emails/issues/54)) TypeScript: a feature cannot use `ctx.database.insert`, `upsert` or `query`, and saved database actions reject every product tag. The .NET SDK accepts the tag.
33. ([#55](https://github.com/Ductape-LLC/ductape-emails/issues/55)) .NET: overlapping database calls fail, and can leave the connection closed until `CloseAll`. `PaymentDatabase` queues its calls because of this.
34. ([#56](https://github.com/Ductape-LLC/ductape-emails/issues/56)) **TypeScript graph calls by node id also change the node with internal id 4** on Neo4j 5: 5 `createRelationship` calls made 18 relationships.
35. ([#57](https://github.com/Ductape-LLC/ductape-emails/issues/57)) TypeScript email notifications are never sent, but answer `sent: true`. Neither SDK reports a mail server that is down.
36. ([#58](https://github.com/Ductape-LLC/ductape-emails/issues/58)) TypeScript models send the text `$Secret{...}` instead of the stored API key; budgets are refused; agents cannot be saved, so they cannot run.
37. ([#59](https://github.com/Ductape-LLC/ductape-emails/issues/59)) The warehouse has no usable sources in TypeScript. In .NET, a failed transaction reports a successful rollback that did not happen, and graph sources are always empty.
38. ([#60](https://github.com/Ductape-LLC/ductape-emails/issues/60)) Cloudinary storage drops file extensions, so `report.csv` overwrites `report.txt`.
39. ([#61](https://github.com/Ductape-LLC/ductape-emails/issues/61)) `publishIdempotent` never deduplicates; an app's first action cannot be dispatched (TypeScript); .NET cannot reach an `amqps` broker without a port in the URL.
40. ([#62](https://github.com/Ductape-LLC/ductape-emails/issues/62)) Database triggers never run and cannot be saved (TypeScript).
41. ([#63](https://github.com/Ductape-LLC/ductape-emails/issues/63)) Browser SDK: realtime dials an address that answers 404, and `databases.connect` fails with a stack overflow on the server.

## 11. Risks

| Risk | Mitigation |
|---|---|
| The C# SDK lacks whole capabilities | record `not-exposed` and keep the C# side to what exists; the gap is the finding |
| Free-tier limits (Upstash commands, Neon compute hours) | small, seeded test runs; record any limit we hit |
| Beta APIs change mid-project | pin exact SDK versions; re-run the matrix on each upgrade, which is the point of the harness |
| Ductape Cloud cannot reach local services | none needed: the SDK calls apps from our own process. Inbound webhooks to Ductape come from our mocks |
| Laptop disk space | no local databases; clean up Docker after any use |
