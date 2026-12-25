using ShowTape.Experiments.Commerce;
using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Platform;
using ShowTape.Experiments.Support;

// Usage: dotnet run --project dotnet/experiments/ShowTape.Experiments [-- P1-sessions E12 ...]
var catalogue = new Dictionary<string, (string Title, Func<Laboratory, Experiment, Task> Body)>
{
    ["P1-sessions"] = ("Sessions: start, verify, refresh, revoke, list", SessionsExperiment.RunAsync),
    ["E12"] = ("Secrets are scoped per environment", SecretsExperiment.RunAsync),
    ["P1-databases"] = ("Databases: catalogue schema, queries, writes, transactions", DatabasesExperiment.RunAsync),
    ["P1-cache"] = ("Cache: set, get, expiry and invalidation", CacheExperiment.RunAsync),
    ["P1-product"] = ("Products, environments and logs", ProductExperiment.RunAsync),
    ["P2-payments"] = ("Payments: one charge and balanced books, whatever fails", PaymentsExperiment.RunAsync),
    ["P2-durability"] = ("Durable payments: retries, rollback, replay, idempotency", DurabilityExperiment.RunAsync),
    ["E06"] = ("Webhooks: links, and saved database actions", WebhooksExperiment.RunAsync),
    ["P2-notifications"] = ("Notifications: email over SMTP", NotificationsExperiment.RunAsync),
    ["P2-storage"] = ("Storage: receipts on Cloudinary", StorageExperiment.RunAsync),
    ["E11"] = ("Jobs: retries with backoff", JobsExperiment.RunAsync),
    ["P3-events"] = ("Events: delivery, order and idempotency", EventsExperiment.RunAsync),
    ["P4-graph"] = ("Graph: nodes, relationships and transactions, on Neo4j", GraphExperiment.RunAsync),
    ["P4-vectors"] = ("Vectors: product search", VectorsExperiment.RunAsync),
    ["P4-warehouse"] = ("Warehouse: one query across Postgres and Neo4j", WarehouseExperiment.RunAsync),
};

Console.SetOut(TextWriter.Null); // the SDK logs to stdout; results go to stderr
var laboratory = await Laboratory.OpenAsync(LocalSettings.Load());
foreach (var id in args.Length == 0 ? [.. catalogue.Keys] : args)
{
    var (title, body) = catalogue[id];
    await laboratory.RunAsync(id, title, body);
}

Environment.Exit(0); // connections would otherwise keep the process alive
