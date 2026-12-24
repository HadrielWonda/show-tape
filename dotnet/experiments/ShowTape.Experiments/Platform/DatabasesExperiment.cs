using System.Text.Json;
using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P1-databases: catalogue schema, queries, writes and transactions, through the C# SDK.</summary>
internal static class DatabasesExperiment
{
    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var database = lab.Client.Database;
        var table = Laboratory.Unique("showtape_catalogue");

        Dictionary<string, object?> On(params (string Key, object? Value)[] extra) => lab.Target([("database", "showtape_postgres"), ("table", table), .. extra]);
        Dictionary<string, object?> Row(string sku, string name, decimal price, int stock) => new() { ["sku"] = sku, ["name"] = name, ["price"] = price, ["stock"] = stock };
        Dictionary<string, object?> Where(string column, object? value) => new() { [column] = value };
        string Skus(Dictionary<string, object?> result) =>
            Json.At(result, "data") is { ValueKind: JsonValueKind.Array } rows
                ? string.Join(",", rows.EnumerateArray().Select(row => Json.Text(row, "sku")).Order(StringComparer.Ordinal))
                : Json.Of(result);

        await experiment.CheckAsync("connect and list tables", "databases.connect databases.listTables", () =>
        {
            database.Connect(On());
            return Task.FromResult($"{database.ListTables(On()).Count} tables");
        });
        await experiment.CheckAsync("raw SQL creates the catalogue table", "databases.raw", () =>
        {
            database.Raw(On(("query", $"CREATE TABLE {table} (sku text PRIMARY KEY, name text NOT NULL, price numeric(12,2) NOT NULL, stock int NOT NULL DEFAULT 0)")));
            Claim.Holds(database.ListTables(On()).Contains(table), "not listed afterwards");
            return Task.FromResult("created and listed");
        });
        await experiment.CheckAsync("insert writes one row and many rows", "databases.insert", () =>
        {
            var one = database.Insert(On(("data", Row("A", "Tape", 10.5m, 5)), ("returning", true)));
            var many = database.Insert(On(("data", new List<object?> { Row("B", "Reel", 20m, 2), Row("C", "Deck", 199.99m, 0) })));
            Claim.Holds(Json.Text(one, "count") == "1" && Json.Text(many, "count") == "2", $"{Json.Of(one)} {Json.Of(many)}");
            return Task.FromResult($"counts 1 and 2; returned {Json.Of(one)}");
        });
        await experiment.CheckAsync("query filters with comparison operators", "databases.query", () =>
        {
            var found = database.Query(On(("where", Where("price", Where("$gt", 15)))));
            Claim.Holds(Skus(found) == "B,C", Json.Of(found));
            return Task.FromResult($"price > 15 gives B and C; price comes back as {Json.At(found, "data", "0", "price").ValueKind}");
        });
        await experiment.CheckAsync("update and upsert change the right rows", "databases.update databases.upsert", () =>
        {
            database.Update(On(("data", Where("stock", 9)), ("where", Where("sku", "A"))));
            database.Upsert(On(("data", Row("B", "Reel 2", 21m, 2)), ("conflictKeys", new List<string> { "sku" })));
            var renamed = database.Query(On(("where", Where("name", "Reel 2"))));
            Claim.Holds(Skus(renamed) == "B" && database.Count(On()) == 3, $"{Json.Of(renamed)}, count {database.Count(On())}");
            return Task.FromResult("3 rows still, B replaced");
        });
        await experiment.CheckAsync("count and sum agree with the data", "databases.count databases.sum", () =>
        {
            var (count, sum) = (database.Count(On()), database.Sum(On(("column", "stock"))));
            Claim.Holds(count == 3 && Math.Abs(sum - 11) < 0.001, $"count {count}, sum {sum} (expected 3 and 11)");
            return Task.FromResult("3 and 11");
        });
        await experiment.CheckAsync("a rolled-back transaction leaves nothing behind", "databases.beginTransaction databases.insert", () =>
        {
            var transaction = database.BeginTransaction(On());
            database.Insert(On(("data", Row("TX", "Ghost", 1m, 1)), ("transaction", transaction)));
            transaction.Rollback();
            Claim.Holds(database.Count(On(("where", Where("sku", "TX")))) == 0, "the row survived the rollback");
            return Task.FromResult("row absent after rollback");
        });
        await experiment.CheckAsync("a committed transaction is visible, and only after commit", "databases.beginTransaction databases.insert", () =>
        {
            var transaction = database.BeginTransaction(On());
            database.Insert(On(("data", Row("TX2", "Real", 1m, 1)), ("transaction", transaction)));
            var during = database.Count(On(("where", Where("sku", "TX2"))));
            transaction.Commit();
            var after = database.Count(On(("where", Where("sku", "TX2"))));
            Claim.Holds(during == 0 && after == 1, $"rows seen from outside during: {during}, after commit: {after}");
            return Task.FromResult("0 rows seen from outside before commit, 1 after");
        });
        await experiment.CheckAsync("delete removes only what matches", "databases.delete", () =>
        {
            database.Delete(On(("where", Where("sku", "C"))));
            var left = Skus(database.Query(On()));
            Claim.Holds(left == "A,B,TX2", left);
            return Task.FromResult($"left: {left}");
        });
        await experiment.CheckAsync("delete with an empty where is refused", "databases.delete", () =>
            Claim.RefusedAsync(() => Task.FromResult(database.Delete(On(("where", new Dictionary<string, object?>())))), "delete with an empty where (which empties the table)"));
        await experiment.CheckAsync("ten overlapping queries all succeed, and so does the next one", "databases.query databases.count", async () =>
        {
            var errors = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => Task.Run(() => CaptureName(() => database.Query(On())))));
            var next = CaptureName(() => database.Count(On()));
            database.CloseAll();
            database.Connect(On());
            Claim.Holds(errors.All(error => error == "ok") && next == "ok", $"overlapping: {string.Join(", ", errors.CountBy(error => error).Select(pair => $"{pair.Value} {pair.Key}"))}; next call: {next}");
            return "10 ok, next ok";
        });
        await experiment.CheckAsync("the table can be dropped", "databases.dropTable", () =>
        {
            database.Raw(On(("query", $"DROP TABLE {table}")));
            Claim.Holds(!database.ListTables(On()).Contains(table), "still listed");
            return Task.FromResult("dropped");
        });
    }

    private static string CaptureName(Action operation)
    {
        try
        {
            operation();
            return "ok";
        }
        catch (Exception error)
        {
            return error.GetType().Name;
        }
    }
}
