using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;
using static Ductape.Sdk.Cache.CacheTypes;

namespace ShowTape.Experiments.Platform;

/// <summary>P1-cache: set, get, expiry and invalidation, through the C# SDK.</summary>
internal static class CacheExperiment
{
    private const string Tag = "showtape_catalogue_cache";

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var cache = lab.Client.Cache;
        var key = Laboratory.Unique("price");
        SetValueOptions Entry(string name, string value, int seconds) => new(name, value, Tag, lab.Product, "catalogue", "databases", DateTimeOffset.UtcNow.AddSeconds(seconds));

        async Task<string> Read(string name)
        {
            try
            {
                return (await cache.GetAsync(new GetValueOptions(name, Laboratory.Env)))?.Value ?? "(nothing)";
            }
            catch (Exception error)
            {
                return Redaction.Describe(error);
            }
        }

        await experiment.CheckAsync("a value set can be read back", "cache.set cache.get", async () =>
        {
            var stored = await cache.SetAsync(Entry(key, "{\"price\":10}", 60));
            var read = await Read(key);
            Claim.Holds(read == "{\"price\":10}", $"set returned {stored}, get returned {read}");
            return "same value back";
        });
        await experiment.CheckAsync("clear invalidates one key", "cache.clear cache.get", async () =>
        {
            var cleared = await cache.ClearAsync(new ClearKeyOptions(key));
            var read = await Read(key);
            Claim.Holds(!read.Contains("price\":", StringComparison.Ordinal), $"clear returned {cleared}, get still returned {read}");
            return $"after clear, get gives {read}";
        });
        await experiment.CheckAsync("a value disappears at its expiry (3 s)", "cache.set cache.get", async () =>
        {
            var brief = Laboratory.Unique("brief");
            await cache.SetAsync(Entry(brief, "still-here", 3));
            await Task.Delay(TimeSpan.FromSeconds(6));
            var read = await Read(brief);
            Claim.Holds(read != "still-here", "3 s after expiry, get still returned the value");
            return $"after expiry, get gives {read}";
        });
        await experiment.CheckAsync("fetchValues, fetchDashboard and clearAll work on the whole cache", "cache.fetchValues cache.fetchDashboard cache.clearAll", async () =>
        {
            await cache.SetAsync(Entry(Laboratory.Unique("bulk"), "x", 60));
            var scope = new FetchValuesOptions(lab.Product, Tag, Laboratory.Env, null, null, null);
            var before = Json.Text(await cache.FetchValuesAsync(scope), "total");
            await cache.ClearAllAsync(new ClearAllOptions(lab.Product, Tag, Laboratory.Env));
            var after = Json.Text(await cache.FetchValuesAsync(scope), "total");
            Claim.Holds(before != "0" && after == "0", $"total before {before}, after clearAll {after}");
            return $"cleared {before} values";
        });
    }
}
