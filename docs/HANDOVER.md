# Handover to the Ductape team

What is left to test in ShowTape, in the order we suggest, with enough detail to start each item. Written on 2027-01-01. The [README](../README.md) explains what ShowTape is and how to show it to a customer.

**Where it stands:** the website and its eleven demos work. 50 test runs cover the TypeScript and C# SDKs, the CLI, and the NestJS, React and Vue packages ([REPORT.md](REPORT.md)). 47 issues are filed, #27 to #73, and all are open.

## 1. Before anything else

1. Fill in `.env.local` with your own workspace and keys ([BYO-KEYS.md](BYO-KEYS.md)).
2. Run `npm install`, then `npm run demo`. **This has never been run in a fresh workspace, only in the one ShowTape was built in.** If a setup step fails, that is the first thing to fix.
3. Stop the demo before running experiments, because both use the same ports.
4. Run experiments one at a time on a slow connection. Together, they can time out.

## 2. Fix first

These do damage without an error, so a customer finds out late:

| Issue | What happens |
|---|---|
| [#72](https://github.com/Ductape-LLC/ductape-emails/issues/72) | NestJS: a payment made as the docs show is never sent, and looks successful |
| [#67](https://github.com/Ductape-LLC/ductape-emails/issues/67) | Importing into an app that exists deletes its other actions |
| [#49](https://github.com/Ductape-LLC/ductape-emails/issues/49) | `idempotency_key` is ignored: ten calls, ten charges |
| [#43](https://github.com/Ductape-LLC/ductape-emails/issues/43) | .NET: a delete with an empty `where` empties the table |
| [#56](https://github.com/Ductape-LLC/ductape-emails/issues/56) | Graph calls can change a node that wasn't named |
| [#60](https://github.com/Ductape-LLC/ductape-emails/issues/60) | `report.csv` overwrites `report.txt` in storage |
| [#57](https://github.com/Ductape-LLC/ductape-emails/issues/57) | TypeScript: emails are reported as sent and never are |

The full list, by severity, is in [REPORT.md](REPORT.md). Security problems are not listed there: they were reported to hello@ductape.app.

## 3. Tests that are written and wait for a fix

Run these again when the fix ships.

| Fix | Command |
|---|---|
| [#46](https://github.com/Ductape-LLC/ductape-emails/issues/46) logs | `dotnet run --project dotnet/experiments/ShowTape.Experiments -- P1-product` |
| [#53](https://github.com/Ductape-LLC/ductape-emails/issues/53) webhooks | `npm run webhooks -w @showtape/p2-commerce` |
| [#58](https://github.com/Ductape-LLC/ductape-emails/issues/58) agents | `npm run agents -w @showtape/p4-data-ai` |
| [#59](https://github.com/Ductape-LLC/ductape-emails/issues/59) warehouse | `npm run warehouse -w @showtape/p4-data-ai` |
| [#62](https://github.com/Ductape-LLC/ductape-emails/issues/62) database triggers | `npm run triggers -w @showtape/p4-data-ai` |
| [#63](https://github.com/Ductape-LLC/ductape-emails/issues/63) realtime | `npm run live-tokens -w @showtape/p3-browser` |
| [#65](https://github.com/Ductape-LLC/ductape-emails/issues/65) work tracker | `npm run agents -w @showtape/p6-work` |
| [#67](https://github.com/Ductape-LLC/ductape-emails/issues/67), [#70](https://github.com/Ductape-LLC/ductape-emails/issues/70) imports | `npm run imports -w @showtape/p6-tools` |
| [#68](https://github.com/Ductape-LLC/ductape-emails/issues/68) `ductape apply` | `npm run apply -w @showtape/p6-tools` |
| [#69](https://github.com/Ductape-LLC/ductape-emails/issues/69) `ductape generate` | `npm run generate -w @showtape/p6-tools` |
| [#72](https://github.com/Ductape-LLC/ductape-emails/issues/72), [#73](https://github.com/Ductape-LLC/ductape-emails/issues/73) frameworks | `npm run nestjs -w @showtape/p6-frameworks` (also `react`, `vue`) |

The package versions are fixed in each folder's `package.json`. Raise the version, run `npm install`, run the experiment, then `npm run report`. Close an issue only when its check passes.

## 4. Tests still to write

### Can start now

| Feature | What to check | Where to start |
|---|---|---|
| Browser analytics | Page views and custom events arrive once; `identify` joins a visitor to a customer; nothing is lost when the page closes | `client.analytics` in `@ductape/client`: `track`, `pageview`, `identify`, `enableAutoCapture`, `flush` |
| Browser resilience | Quotas and health status give the same answers as on the server; the publishable key can't get around a limit | `client.resilience.quotas`, `.health`, `.fallbacks`. Fallbacks wait for [#52](https://github.com/Ductape-LLC/ductape-emails/issues/52) |
| Database migrations | `--dry-run` changes nothing; running twice applies once; a failing migration leaves nothing half done; a rollback restores the schema | `ductape db migrate`, with `status` and `rollback`. Use a throwaway database |
| Offline deploy plans | The same input gives the same release hash, and any change gives another; a plan that isn't approved isn't authorised; a secret's value is refused | `ductape deploy plan --spec`, `ductape deploy release-hash`. They don't contact a cloud provider |
| Codebase migration tools | The advice matches a small app you know; nothing is written without `--write`, and never application code | `ductape migrate-codebase --source <app>`, then the `migration-*` commands |
| Vue UI pieces | A piece is published, added to an app, built and drawn | Copy the React check in `experiments/p6-ui`. **A published version can't be deleted**, so publish few |
| C# features | Signals, fallbacks, models, agents, imports and triggers | `dotnet/experiments/ShowTape.Experiments`, and the TypeScript versions in `experiments/p4-data-ai` |

### Need something first

| Feature | What it needs |
|---|---|
| Two coding agents building on the MCP server | A new Claude Code session and a Codex session that haven't seen this repository. Run `npm run mcp-test`; [MCP-TEST.md](MCP-TEST.md) has the steps and marking. On Windows, see [#64](https://github.com/Ductape-LLC/ductape-emails/issues/64) |
| Agents finding UI components through MCP (E17) | The same kind of session, and component descriptions stored as vectors |
| Connecting a marketplace app to a product | A product you can throw away. We didn't try it in the shared one, because we don't know if it can be undone |
| A real deployment | A cloud account, and someone who accepts its cost |
| Self-hosting (`ductape install`, `ductape start`) | Docker and free disk space |
| Push notifications | A push provider's account and a device to receive them |
| A release that rolls back (E15) | [#54](https://github.com/Ductape-LLC/ductape-emails/issues/54) |
| Agents that wait for a person or work together | [#58](https://github.com/Ductape-LLC/ductape-emails/issues/58) |
| Semantic joins in the warehouse | [#59](https://github.com/Ductape-LLC/ductape-emails/issues/59), for the TypeScript SDK |

E15, E17 and the other numbered experiments are described in [PLAN.md](PLAN.md).

## 5. How to add a test

Copy a small one: `experiments/p6-tools/src/marketplace.ts` for the CLI, or `experiments/p2-commerce/src/storage.ts` for the SDK. A check returns its evidence, or fails with the reason:

```ts
await runExperiment(identity, 'Database migrations', async (experiment) => {
  await experiment.check({ name: 'a dry run changes nothing', operations: [], limit: 60_000 }, async () => {
    const tables = await listTables();
    expectClaim(!tables.includes('showtape_new'), tables.join(', '));
    return tables.join(', ');
  });
});
```

- The result is saved in `docs/results`, and `npm run report` adds it to the report.
- Add `security: true` to a check whose failure would show how to attack Ductape. **This repository is public:** such a failure goes to `docs/results/private`, which Git ignores.
- Use `CheckBlocked` when the test couldn't run, so that it doesn't count as a failure of Ductape.
- Compare with what really happened, for example the mock provider's ledger or the row in Postgres. An SDK's "success" is not evidence.
- Add a new issue to `docs/issues.json`.
- Before you push: `npm run lint && npm run typecheck && npm test`.

To add a demo for customers, see "Where things are" in the [README](../README.md). Use only features whose tests pass.

## 6. What the tests left in the original workspace

This matters only to whoever cleans up `goose_tape`. Nearly everything ShowTape made there starts with `showtape`, and none of it is real customer data. These have no automatic clean-up:

- App `showtape_postman`; session type `showtape_applied`; channel `showtape-applied` and its two secrets; broker `showtape-applied-broker`
- UI pieces `showtape-tokens` and `showtape-price`, which can't be deleted
- Test tables and rows in the Postgres databases, and nodes in Neo4j

The website and the experiments need the other `showtape` components, so don't delete by prefix alone if you still use this workspace.
