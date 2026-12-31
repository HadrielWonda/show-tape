using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>E06: the app webhook defined by the TypeScript experiment, seen and enabled from the C# SDK.</summary>
internal static class WebhooksExperiment
{
    private const string App = "showtape_paystack";
    private const string Webhook = "showtape_payments";

    /// <summary>Reserved for documentation, so nothing real receives the forwarded events.</summary>
    private const string ForwardTo = "https://example.com/webhooks/paystack";

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var webhooks = lab.Client.Product.Apps.Webhooks;
        Dictionary<string, object?> Request(params (string Key, object? Value)[] extra) => new(
            extra.Select(pair => KeyValuePair.Create(pair.Key, pair.Value)))
        {
            ["product"] = lab.Product,
            ["access_tag"] = lab.AppTag(App),
            ["webhook_tag"] = Webhook,
        };

        await experiment.CheckAsync("the product sees the app's webhook and its event", "products.fetchAppWebhooks", async () =>
        {
            var listed = await webhooks.ListAsync(lab.Product, lab.AppTag(App));
            Claim.Holds(Json.Of(listed).Contains("charge_success", StringComparison.Ordinal), $"{listed.Count} listed, no charge_success");
            return $"{listed.Count} listed, with charge_success";
        });
        await experiment.CheckAsync("enable registers the webhook", "products.enable", async () =>
        {
            var env = new Dictionary<string, object?> { ["slug"] = Laboratory.Env, ["url"] = ForwardTo, ["method"] = "POST", ["auth"] = new Dictionary<string, object?>() };
            await webhooks.EnableAsync(Request(("envs", new List<object?> { env })));
            return "enabled";
        });
        await experiment.CheckAsync("generateLink gives a Ductape-hosted URL for a product environment", "products.generateLink", async () =>
        {
            var link = await webhooks.GenerateLinkAsync(Request(("env", Laboratory.Env), ("url", ForwardTo), ("method", "POST")));
            return $"on {new Uri(link).Host}";
        });
        await experiment.CheckAsync("a saved database action can be created under the product's own tag", "databases.createAction databases.deleteAction", async () =>
        {
            var tag = $"{lab.Product}:showtape_postgres:{Laboratory.Unique("showtape_probe")}";
            await lab.Client.Database.CreateActionAsync(new Dictionary<string, object?>
            {
                ["name"] = "Probe",
                ["tag"] = tag,
                ["tableName"] = "none",
                ["operation"] = "query",
                ["description"] = "ShowTape: created and deleted by E06",
                ["template"] = "SELECT 1",
            });
            await lab.Client.Database.DeleteActionAsync(tag);
            return "created and deleted";
        });
    }
}
