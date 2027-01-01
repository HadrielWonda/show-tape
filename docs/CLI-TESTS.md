# Tests of the Ductape CLI

The work tracker, UI pieces, the marketplace, imports, code generation and declared resources. These are used through the CLI rather than an SDK. All were tested with `@ductape/cli` 0.7.0 against Ductape Cloud. The numbers are in [REPORT.md](REPORT.md), and every check's evidence is in [results](results).

## Before you run them

1. Fill in `.env.local` ([BYO-KEYS.md](BYO-KEYS.md)).
2. Install the CLI and log in: `npm install -g @ductape/cli`, then `ductape login`.
3. Run `npm run demo` once, which registers the mock Paystack app, then stop it.

| Experiment | Command | Time | Needs a person |
|---|---|---|---|
| `P6-work` | `npm run agents -w @showtape/p6-work` | about 2 minutes | no |
| `P6-approvals` | `npm run people -w @showtape/p6-work` | up to 10 minutes | yes, for a code sent by email |
| `P6-ui` | `npm run pieces -w @showtape/p6-ui` | about 1.5 minutes | no |
| `P6-marketplace` | `npm run marketplace -w @showtape/p6-tools` | about 2 minutes | no |
| `P6-imports` | `npm run imports -w @showtape/p6-tools` | about 3 minutes | no |
| `P6-generate` | `npm run generate -w @showtape/p6-tools` | about 3 minutes | no |
| `P6-apply` | `npm run apply -w @showtape/p6-tools` | about 3.5 minutes | no |

On a slow connection these take much longer. An answer such as "no answer within 180s" in the evidence is about the connection, not Ductape: run it again.

Run `npm run report` afterwards to update the report.

## Work tracker (`ductape work`)

The tracker is where people and coding agents plan, take and finish work on a product. Ductape's docs are at [docs.ductape.app/work](https://docs.ductape.app/work/overview).

### What agents do: `P6-work`

Two test agents, one acting as Claude Code and one as Codex, work at the same time. 13 of 15 checks pass.

**What works**

- A plan is published in one call, and publishing it again adds nothing.
- When two agents claim one task at once, one gets it.
- An agent is warned when another holds work on the same files.
- A task that waits on another can't be taken early, and is freed when the other is finished.
- Work can't be finished with a Ductape component that doesn't exist.
- Test runs are recorded with their counts and exit code.
- Critical work that an agent finishes waits for a person.
- Agents are refused when they try to approve or cancel work, or to change the policy, rules or keys.
- The hooks for Claude Code, Codex and Cursor are written, and the Claude Code ones remind an agent that edits without a claim.

**What doesn't** ([#65](https://github.com/Ductape-LLC/ductape-emails/issues/65))

- Blocked work stays `blocked` after its blocker is done.
- Work held by a session that ends becomes `paused`, not `ready` as documented, so other agents aren't offered it.

One more check failed and was reported to Ductape privately, so it is left out here.

On Windows, the tracker's MCP tools fail like every other MCP tool that uses the CLI ([#64](https://github.com/Ductape-LLC/ductape-emails/issues/64)).

### What only a person may do: `P6-approvals`

7 of 8 checks pass: approving work, sending it back with a note, the work policy, pausing an agent, a rule that opens work after failures, and cancelling.

**What doesn't** ([#71](https://github.com/Ductape-LLC/ductape-emails/issues/71)): three reports of the same incident, sent to an intake key at the same moment, open three items instead of one. Reports that arrive one after another aren't tested.

Run it in your own terminal, with the demo and the mocks stopped. Ductape emails you one six-digit code and the terminal asks for it. An agent can't run it for you, which is the point of the code.

- It changes the workspace's work policy for a few seconds at a time and puts it back. If it is interrupted, check with `ductape work policy`.
- At the end it cancels every open item whose title starts with `showtape_work`, including those earlier runs left waiting for approval.
- If it says it couldn't reach Ductape, nothing was changed. Run it again.
- Use a good connection. Ductape's confirmation lasts 15 minutes, and a slow connection can make the run longer than that.

The Free plan allows three agent sessions at once, and these tests use up to three. End your own sessions first if you see `PLAN_LIMIT`.

## UI pieces (`ductape ui`)

A UI piece is frontend source, such as a component or a set of design tokens, that a workspace publishes once. Each application adds an exact version to its own repository and builds it with its own bundler. This is how Ductape can share a style guide between frontends. We couldn't find it on docs.ductape.app; `ductape ui --help` lists the commands.

### How it goes

```sh
ductape ui create price-tag --framework react    # write it in ductape/ui/price-tag
ductape ui validate price-tag
ductape ui publish price-tag                     # a published version is final
```

In another application:

```sh
ductape ui add price-tag
ductape ui update price-tag                      # later, to get a newer version
ductape ui verify                                # in CI: nothing was edited
```

```tsx
import { PriceTag } from '#ui/price-tag';
```

### What was tested: `P6-ui`

Design tokens and a React price component that uses them are published in two versions, then added to a small test application. 13 of 16 checks pass.

**What works**

- Adding the component also adds the exact version of the tokens it uses.
- The application builds and shows ₦4,500 in the shared colour. After `update`, it shows it in the new one.
- A published version can't be replaced with different content.
- Edited copies and artifacts that differ from the lockfile are caught, and `install` restores the published source.
- Code that reads `process.env`, imports undeclared packages or contains a live Stripe key is refused before publishing.
- A deprecated version warns whoever adds it, and `latest` stops choosing it.

**What doesn't** ([#66](https://github.com/Ductape-LLC/ductape-emails/issues/66))

- `--typecheck` fails for every piece with TypeScript 6. It works with 5.9.
- After a git checkout with Windows line endings, `verify` says every piece was modified. Until that is fixed, add `ductape/ui/installed/** -text` to the application's `.gitattributes`.
- A Ductape access key in the source isn't caught. Check for one yourself before publishing.

**Not tested:** building a Vue application with a piece. New Vue pieces were only validated and type-checked.

### What it leaves behind

`showtape-tokens` and `showtape-price`, each in versions 1.0.0 and 1.1.0. Ductape has no command to delete a published version. Running the experiment again publishes nothing new, as long as the content in `experiments/p6-ui/src/sample-pieces.ts` stays the same.

## Marketplace (`ductape marketplace`)

Ready-made apps, such as Paystack, that a product can connect to. `P6-marketplace` only reads, and 4 of 5 checks pass.

- Searching by word or category, listing an app's actions, and the message for an unknown app all work.
- A search doesn't look at actions: "verify transaction" misses Paystack, which has an action with that name ([#70](https://github.com/Ductape-LLC/ductape-emails/issues/70)).
- On a slow connection, `marketplace get paystack` takes up to a minute, because it downloads 1.5 MB.

**Not tested:** connecting a marketplace app to a product. We found no CLI command to disconnect one again.

## Imports

`P6-imports` turns a Postman collection into an app, and a made-up `.env` file into workspace secrets. 3 of 6 checks pass.

- A collection becomes an app, with request bodies and path variables.
- **Importing into an app that exists deletes its other actions**, with or without `--update` ([#67](https://github.com/Ductape-LLC/ductape-emails/issues/67)). Until that is fixed, import only into a new app, or always import the complete collection.
- `secrets-scan-env` tells secrets from settings, never prints a value, and leaves existing secrets alone.
- It skips a password that contains a `$`, even when told to save it ([#70](https://github.com/Ductape-LLC/ductape-emails/issues/70)). Read the preview before you rely on it.

## Code generation (`ductape generate`)

1 of 7 checks passes ([#69](https://github.com/Ductape-LLC/ductape-emails/issues/69)). Payloads are right once the targets are named `access_tag`, `action_tag`, `database_tag` and so on. Of the eight TypeScript snippets we made, none compiles against the SDK. C# and Go snippets are only comments, which include the ids of whoever made them.

## Declared resources (`ductape apply`)

Session types, notification channels and brokers, written in `ductape/*.json` and synced with one command. 3 of 12 checks pass ([#68](https://github.com/Ductape-LLC/ductape-emails/issues/68)).

- Dry runs work, and so does updating a channel or a broker.
- A failed `apply` still exits with 0. In CI, search its output for `failed`.
- None of the three examples in Ductape's docs is accepted. `experiments/p6-tools/src/declarations.ts` has versions that are.
- A session type, or a message in a channel, can be created but not updated.
- Deleting a session type or a channel reports success and deletes nothing.
- Don't reuse the tag of a deleted broker: `apply` says `created`, and there is no broker.

### What these leave behind

The app `showtape_postman`, the session type `showtape_applied`, the channel `showtape-applied` and the broker `showtape-applied-broker`. They point at made-up hosts, and the next run uses them again. The brokers `showtape-applied-events`, `showtape-probe-b2` and `showtape-deleted-events` are marked as deleted but stay in the product's list.

## Still untested

Phase 6 in [PLAN.md](PLAN.md) lists the Ductape features that no test covers yet.
