using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P4-vectors: pgvector, which only the C# SDK can use.</summary>
internal static class VectorsExperiment
{
    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var vector = lab.Client.Vector;
        Dictionary<string, object?> At(params (string Key, object? Value)[] extra) => lab.Target([("vector", "showtape_pgvector"), ("tag", "showtape_pgvector"), .. extra]);
        static Dictionary<string, object?> Product(string id, params double[] values) => new() { ["id"] = id, ["values"] = values.ToList(), ["metadata"] = new Dictionary<string, object?> { ["name"] = id } };

        var isReady = false;
        await experiment.CheckAsync("an index can be created", "vectors.connect vectors.createIndex", () =>
        {
            vector.Connect(At()!);
            try
            {
                vector.CreateIndex(At(("name", "showtape_products"), ("dimensions", 3), ("dimension", 3), ("metric", "cosine"))!);
            }
            catch (Exception error) when (error.Message.Contains("already exists", StringComparison.Ordinal))
            {
                // Made by an earlier run; the SDK cannot list pgvector indexes to check first.
            }


            isReady = true;
            return Task.FromResult("showtape_products");
        });
        if (!isReady)
        {
            return;
        }

        await experiment.CheckAsync("search ranks the closest products first", "vectors.connect vectors.upsert vectors.query", () =>
        {
            vector.Upsert(At(("vectors", new List<object?> { Product("cassette", 0.9, 0.1, 0.2), Product("vinyl", 0.95, 0, 0.1), Product("vhs", 0.1, 0.95, 0.2) }))!);
            var options = At(("topK", 2));
            options["vector"] = new List<double> { 1, 0, 0.1 };
            options["values"] = options["vector"];
            var found = vector.Query(options!);
            var order = $"{Json.Text(found, "matches", "0", "id")},{Json.Text(found, "matches", "1", "id")}";
            Claim.Holds(order == "vinyl,cassette", Json.Of(found));
            return Task.FromResult(order);
        });
        await experiment.CheckAsync("deleteByIds removes a product from the results", "vectors.deleteByIds", () =>
        {
            vector.DeleteByIds(At(("ids", new List<string> { "vinyl" }))!);
            var options = At(("topK", 3));
            options["vector"] = new List<double> { 1, 0, 0.1 };
            options["values"] = options["vector"];
            var found = Json.Of(vector.Query(options!));
            Claim.Holds(!found.Contains("vinyl", StringComparison.Ordinal), found);
            return Task.FromResult("gone");
        });
        await experiment.CheckAsync("a vector with the wrong number of dimensions is refused", "vectors.upsert", () =>
            Claim.RefusedAsync(() => Task.FromResult(vector.Upsert(At(("vectors", new List<object?> { Product("bad", 1, 2) }))!)), "2 values where 3 are declared"));
    }
}
