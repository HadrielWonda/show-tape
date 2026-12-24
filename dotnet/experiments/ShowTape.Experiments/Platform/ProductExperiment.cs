using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P1-product: products, environments and logs, through the C# SDK.</summary>
internal static class ProductExperiment
{
    private static readonly string[] Environments = ["dev", "prd", "stg"];

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var products = lab.Client.Products;

        await experiment.CheckAsync("the product and its three environments can be read", "products.fetch products.list", async () =>
        {
            var product = await products.FetchProductByTagAsync(lab.Product);
            var slugs = (await products.FetchEnvsAsync(lab.Product)).Select(env => Json.Text(env, "slug")).Order(StringComparer.Ordinal).ToList();
            Claim.Holds(Environments.All(slugs.Contains), string.Join(", ", slugs));
            return $"product \"{Json.Text(product, "name")}\", environments {string.Join(", ", slugs)}";
        });
        await experiment.CheckAsync("a duplicate environment slug is refused", "products.create", () =>
            Claim.RefusedAsync(
                () => products.CreateEnvAsync(
                    lab.Product,
                    new Dictionary<string, object?> { ["env_name"] = "Development", ["slug"] = "dev", ["description"] = "duplicate", ["active"] = true },
                    true),
                "creating dev a second time"));
        await experiment.CheckAsync("logs can be fetched", "logs.fetch", async () =>
        {
            var logs = await lab.Client.Logs.FetchAsync(new Dictionary<string, object?> { ["component"] = "product", ["tag"] = lab.Product, ["env"] = Laboratory.Env, ["limit"] = 5 });
            return Json.Of(logs)[..Math.Min(200, Json.Of(logs).Length)];
        });
        await experiment.CheckAsync("productObservability answers", "logs.productObservability", async () =>
        {
            var summary = Json.Of(await lab.Client.Logs.ProductObservabilityAsync(lab.Product, new Dictionary<string, object?> { ["env"] = Laboratory.Env }));
            return summary[..Math.Min(200, summary.Length)];
        });
    }
}
