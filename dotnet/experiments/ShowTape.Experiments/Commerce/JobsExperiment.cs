using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>E11: background jobs dispatched and worked by the C# SDK.</summary>
internal static class JobsExperiment
{
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(20);

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        using var mocks = await MockProviders.StartAsync(lab.Settings.Repository);
        lab.Client.Monitor();
        async Task<string> DispatchAsync(string text, string action, params (string Key, object? Value)[] options)
        {
            var body = new Dictionary<string, object?> { ["to"] = "buyer@example.com", ["text"] = text };
            var input = new Dictionary<string, object?> { ["body"] = body };
            var job = await lab.Client.Api.DispatchAsync(lab.Target([("app", "goose_tape:showtape_email_primary:goose_tape"), ("action", action), ("input", input), .. options])!);
            return Json.Text(job, "job_id");
        }

        await experiment.CheckAsync("a dispatched action runs once", "actions.dispatch", async () =>
        {
            var text = Laboratory.Unique("job");
            var id = await DispatchAsync(text, "send_replied");
            await Eventually.HoldsAsync(async () => (await mocks.EmailsAsync(text)).Count > 0, Patience);
            await Task.Delay(TimeSpan.FromSeconds(2));
            var emails = (await mocks.EmailsAsync(text)).Count;
            Claim.Holds(emails == 1, $"{emails} emails for job {id}");
            return "1 email";
        });
        await experiment.CheckAsync("E11: a job with retries: 3 survives two 503s, waiting about 1 s and then 2 s", "actions.dispatch", async () =>
        {
            var text = Laboratory.Unique("job");
            await mocks.InjectEmailAsync(new { route = "POST /send", kind = "status", status = 503, times = 2 });
            await DispatchAsync(text, "send_replied", ("retries", 3));
            await Eventually.HoldsAsync(async () => (await mocks.EmailsAsync(text)).Count > 0, Patience);
            await mocks.InjectEmailAsync();
            var times = await mocks.EmailRequestTimesAsync(text);
            var gaps = times.Zip(times.Skip(1), (first, second) => second - first).ToList();
            var seen = $"{times.Count} requests, gaps [{string.Join(",", gaps)}] ms";
            Claim.Holds(times.Count == 3 && gaps[0] is > 800 and < 4000 && gaps[1] is > 1600 and < 6000, seen);
            return seen;
        });
        await experiment.CheckAsync("an app's first action can be dispatched", "actions.dispatch", async () =>
        {
            await DispatchAsync("first", "send");
            return "accepted";
        });
    }
}
