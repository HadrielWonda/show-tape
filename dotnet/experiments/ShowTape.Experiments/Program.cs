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
};

Console.SetOut(TextWriter.Null); // the SDK logs to stdout; results go to stderr
var laboratory = await Laboratory.OpenAsync(LocalSettings.Load());
foreach (var id in args.Length == 0 ? [.. catalogue.Keys] : args)
{
    var (title, body) = catalogue[id];
    await laboratory.RunAsync(id, title, body);
}

Environment.Exit(0); // connections would otherwise keep the process alive
