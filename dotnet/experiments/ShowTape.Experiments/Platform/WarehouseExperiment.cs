using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P4-warehouse: Postgres and Neo4j in one query, through the C# SDK, which can register sources.</summary>
internal static class WarehouseExperiment
{
    private const string Postgres = "showtape_postgres";
    private const string Neo4j = "showtape_neo4j";

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var (warehouse, database, graph) = (lab.Client.Warehouse, lab.Client.Database, lab.Client.Graph);
        var (table, label) = (Laboratory.Unique("showtape_stock"), Laboratory.Unique("ShowTapeStock"));
        Dictionary<string, object?> On(string query) => lab.Target(("database", Postgres), ("query", query));
        Dictionary<string, object?> Stock(string entity) => new() { ["type"] = "database", ["tag"] = Postgres, ["entity"] = entity, ["alias"] = "s" };
        var products = new Dictionary<string, object?> { ["type"] = "graph", ["tag"] = Neo4j, ["entity"] = label, ["alias"] = "p" };

        database.Connect(On("SELECT 1")!);
        database.Raw(On($"CREATE TABLE {table} (sku text PRIMARY KEY, quantity int NOT NULL)")!);
        database.Raw(On($"INSERT INTO {table} VALUES ('A', 5), ('B', 0), ('C', 9)")!);
        graph.Connect(lab.Target(("graph", Neo4j))!);
        foreach (var (sku, name) in new[] { ("A", "Tape"), ("B", "Reel") })
        {
            graph.CreateNode(new() { ["labels"] = new List<string> { label }, ["properties"] = new Dictionary<string, object?> { ["sku"] = sku, ["name"] = name } });
        }

        warehouse.RegisterDatabase(Postgres, Laboratory.Env, lab.Product);
        warehouse.RegisterGraph(Neo4j, Laboratory.Env, lab.Product);

        await experiment.CheckAsync("select reads one source with a filter", "warehouse.select", () =>
        {
            var rows = warehouse.Select(Stock(table)!, new() { ["where"] = new Dictionary<string, object?> { ["quantity"] = new Dictionary<string, object?> { ["$gt"] = 0 } } });
            var skus = string.Join(",", rows.Select(row => Json.Text(row, "sku")).Order(StringComparer.Ordinal));
            Claim.Holds(skus == "A,C", Json.Of(rows));
            return Task.FromResult(skus);
        });
        await experiment.CheckAsync("select reads the graph", "warehouse.select", () =>
        {
            var rows = warehouse.Select(products!, []);
            Claim.Holds(rows.Count == 2, $"{rows.Count} rows for 2 nodes");
            return Task.FromResult("2 rows");
        });
        await experiment.CheckAsync("one query joins Postgres stock with Neo4j products", "warehouse.query", () =>
        {
            var join = new Dictionary<string, object?> { ["type"] = "inner", ["source"] = products, ["on"] = new Dictionary<string, object?> { ["left"] = "s.sku", ["right"] = "p.sku" } };
            var result = warehouse.Query(new() { ["operation"] = "select", ["from"] = Stock(table)!, ["join"] = new List<object?> { join } });
            var seen = Json.Of(result.GetValueOrDefault("data"));
            Claim.Holds(seen.Contains("Tape", StringComparison.Ordinal) && seen.Contains("Reel", StringComparison.Ordinal) && !seen.Contains("\"C\"", StringComparison.Ordinal), seen);
            return Task.FromResult(seen[..Math.Min(200, seen.Length)]);
        });
        await experiment.CheckAsync("a transaction undoes the first write when the second fails", "warehouse.transaction", () =>
        {
            Dictionary<string, object?> Insert(string entity) => new() { ["operation"] = "insert", ["from"] = Stock(entity), ["data"] = new Dictionary<string, object?> { ["sku"] = "D", ["quantity"] = 1 } };
            var result = warehouse.Transaction([Insert(table)!, Insert($"{table}_missing")!], []);
            var outcome = $"the SDK reported {result["status"]}";
            var left = Json.Text(database.Raw(On($"SELECT count(*)::int AS n FROM {table} WHERE sku = 'D'")!), "data", "0", "n");
            Claim.Holds(left == "0", $"{left} rows left; {outcome}");
            return Task.FromResult($"undone; {outcome}");
        });
        graph.Query($"MATCH (n:{label}) DETACH DELETE n", []);
        database.Raw(On($"DROP TABLE {table}")!);
    }
}
