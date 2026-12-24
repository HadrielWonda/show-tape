using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>
/// P2-durability: the features published by the TypeScript experiment of the same name, run by the C# SDK,
/// which executes them in its own process. Run the TypeScript one first.
/// </summary>
internal static class DurabilityExperiment
{
    private const string Payment = "showtape_payment";

    private static readonly (string Strategy, string Refunds)[] Strategies =
        [("reverse_all", "20,100"), ("reverse_critical", "100"), ("none", string.Empty)];

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        using var mocks = await MockProviders.StartAsync(lab.Settings.Repository);
        var features = lab.Client.Features;

        static string NewOrder() => Laboratory.Unique("order");
        async Task<int> ChargesAsync(string order) => (await mocks.EffectsAsync("charge", order)).Count;
        Task<Dictionary<string, object?>> ExecuteAsync(string tag, string order, params (string Key, object? Value)[] options)
        {
            var input = new Dictionary<string, object?> { ["order"] = order, ["unknown"] = $"{order}-unknown" };
            return features.ExecuteAsync(lab.Target([("tag", tag), ("input", input), .. options]))!;
        }

        await experiment.CheckAsync("a payment feature runs and charges once", "features.execute", async () =>
        {
            var order = NewOrder();
            var result = await ExecuteAsync(Payment, order);
            var charges = await ChargesAsync(order);
            Claim.Holds(charges == 1, $"status {Json.Text(result, "status")}, {charges} charges: {Json.Of(result)}");
            return $"status {Json.Text(result, "status")}, 1 charge";
        });
        await experiment.CheckAsync("E02: an API step with retries: 2 and retry_interval: 1000 survives two 503s, 1 s apart", "features.execute", async () =>
        {
            var order = NewOrder();
            await mocks.InjectAsync(new { route = "POST /charge", kind = "status", status = 503, times = 2 });
            var result = await ExecuteAsync(Payment, order);
            await mocks.InjectAsync();
            var times = await mocks.ChargeTimesAsync(order);
            var gaps = times.Zip(times.Skip(1), (first, second) => second - first).ToList();
            var seen = $"status {Json.Text(result, "status")}, {times.Count} requests, gaps [{string.Join(",", gaps)}] ms";
            Claim.Holds(times.Count == 3 && gaps.All(gap => gap is >= 900 and < 3000), seen);
            return seen;
        });
        foreach (var (strategy, refunds) in Strategies)
        {
            await experiment.CheckAsync($"E03: rollback_strategy {strategy} refunds what it says (FeatureBuilder)", "features.execute", async () =>
            {
                var order = NewOrder();
                var result = await ExecuteAsync($"showtape_rollback_{strategy}", order);
                var refunded = string.Join(",", await mocks.EffectsAsync("refund", order));
                var seen = $"status {Json.Text(result, "status")}; {await ChargesAsync(order)} charges; refunded [{refunded}]";
                Claim.Holds(refunded == refunds && await ChargesAsync(order) == 2, seen);
                return seen;
            });
        }

        await experiment.CheckAsync("E04: a successful payment can be replayed without a second charge", "features.replay", async () =>
        {
            var order = NewOrder();
            var result = await ExecuteAsync(Payment, order);
            await features.ReplayAsync(lab.Target(("feature_id", Json.Text(result, "feature_id"))));
            var charges = await ChargesAsync(order);
            Claim.Holds(charges == 1, $"{charges} charges after replay");
            return "still 1 charge";
        });
        await experiment.CheckAsync("E05: a failed run can be resumed and charges once", "features.resume", async () =>
        {
            var order = NewOrder();
            await mocks.InjectAsync(new { route = "POST /charge", kind = "status", status = 503 });
            var result = await ExecuteAsync(Payment, order);
            await mocks.InjectAsync();
            await features.ResumeAsync(lab.Target(("feature_id", Json.Text(result, "feature_id"))));
            var charges = await ChargesAsync(order);
            Claim.Holds(charges == 1, $"{charges} charges after resuming");
            return "1 charge after resuming";
        });
        await experiment.CheckAsync("E08: the same idempotency_key ten times at once charges once", "features.execute", async () =>
        {
            var order = NewOrder();
            await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => ExecuteAsync(Payment, order, ("idempotency_key", order))));
            var charges = await ChargesAsync(order);
            Claim.Holds(charges == 1, $"{charges} charges from 10 calls");
            return "1 charge from 10 calls";
        });
    }
}
