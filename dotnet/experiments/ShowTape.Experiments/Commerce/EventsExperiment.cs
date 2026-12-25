using System.Collections.Concurrent;
using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>P3-events: the topic made by the TypeScript experiment, produced to and consumed by the C# SDK.</summary>
internal static class EventsExperiment
{
    private const string Topic = "showtape_rabbitmq:showtape_order_paid";
    private static readonly TimeSpan Patience = TimeSpan.FromSeconds(15);

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var events = lab.Client.Events;
        var received = new ConcurrentQueue<string>();
        string[] Of(string order) => [.. received.Where(message => message.Contains(order, StringComparison.Ordinal))];
        Dictionary<string, object?> Message(string order, int number, params (string Key, object? Value)[] extra) =>
            lab.Target([("event", Topic), ("message", new Dictionary<string, object?> { ["order"] = order, ["number"] = number }), .. extra]);

        await experiment.CheckAsync("a topic can be consumed", "events.subscribe", async () =>
        {
            await events.SubscribeAsync(lab.Target(("event", Topic))!, message => received.Enqueue(Json.Of(message)));
            return "subscribed";
        });
        await experiment.CheckAsync("twenty messages arrive once each, in order", "events.publish", async () =>
        {
            var order = Laboratory.Unique("order");
            for (var number = 0; number < 20; number++)
            {
                await events.PublishAsync(Message(order, number)!);
            }

            await Eventually.HoldsAsync(() => Task.FromResult(Of(order).Length >= 20), Patience);
            var isOrdered = Of(order).Select((message, index) => message.Contains($"\"number\":{index}", StringComparison.Ordinal)).All(holds => holds);
            Claim.Holds(Of(order).Length == 20 && isOrdered, $"{Of(order).Length} arrived, in order: {isOrdered}");
            return "20 of 20, in order";
        });
        await experiment.CheckAsync("publishIdempotent delivers one message for five calls with the same key", "events.publishIdempotent", async () =>
        {
            var order = Laboratory.Unique("order");
            for (var call = 0; call < 5; call++)
            {
                await events.PublishIdempotentAsync(Message(order, 1, ("idempotencyKey", order))!);
            }

            await Eventually.HoldsAsync(() => Task.FromResult(Of(order).Length > 0), Patience);
            await Task.Delay(TimeSpan.FromSeconds(2));
            Claim.Holds(Of(order).Length == 1, $"{Of(order).Length} delivered");
            return "1 delivered";
        });
    }
}
