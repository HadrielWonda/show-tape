using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>P2-notifications: the receipt published by the TypeScript experiment, sent by the C# SDK.</summary>
internal static class NotificationsExperiment
{
    private static readonly string[] Expected = ["shop@example.com", "Thank you, Ada"];

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        using var mocks = await MockProviders.StartAsync(lab.Settings.Repository);
        Task<Dictionary<string, object>> SendAsync(string order) => lab.Client.Notifications.EmailAsync(lab.Target(
            ("notification", "showtape_receipts:paid"),
            ("input", new Dictionary<string, object?>
            {
                ["recipients"] = new List<object?> { "buyer@example.com" },
                ["subject"] = new Dictionary<string, object?> { ["order"] = order },
                ["template"] = new Dictionary<string, object?> { ["buyer"] = "Ada" },
            }))!)!;

        await experiment.CheckAsync("email.send reaches the configured SMTP server with sender, subject and body", "notifications.email", async () =>
        {
            var order = Laboratory.Unique("order");
            var answer = await SendAsync(order);
            var sent = await mocks.EmailsAsync(order);
            Claim.Holds(sent.Count == 1, $"{sent.Count} messages arrived; the SDK answered {Json.Of(answer)}");
            string[] missing = [.. Expected.Where(part => !sent[0].Contains(part, StringComparison.Ordinal))];
            Claim.Holds(missing.Length == 0, $"arrived without: {string.Join(", ", missing)}");
            return "arrived with sender, subject and body";
        });
        mocks.Dispose();
        await experiment.CheckAsync("email.send reports a mail server that is down", "notifications.email", () =>
            Claim.RefusedAsync(() => SendAsync(Laboratory.Unique("order")), "an email no server took"));
    }
}
