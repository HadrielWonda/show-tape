using Ductape.Sdk.Runtime;
using ShowTape.Experiments.Harness;
using DuctapeClient = Ductape.Sdk.Ductape;

namespace ShowTape.Experiments.Support;

/// <summary>What every experiment starts from: the settings, the target and a connected client.</summary>
internal sealed class Laboratory(LocalSettings settings, DuctapeClient client)
{
    /// <summary>The environment every experiment targets unless it says otherwise.</summary>
    public const string Env = "dev";

    /// <summary>The connected SDK client.</summary>
    public DuctapeClient Client { get; } = client;

    /// <summary>The settings.</summary>
    public LocalSettings Settings { get; } = settings;

    /// <summary>The product tag.</summary>
    public string Product => Settings.Require("DUCTAPE_PRODUCT");

    /// <summary>The tag the product uses to call one of the workspace's apps: <c>workspace:name:workspace</c>.</summary>
    public string AppTag(string name)
    {
        var workspace = Product.Split(':')[0];
        return $"{workspace}:{name}:{workspace}";
    }

    /// <summary>Logs in with the access key and opens a client on the dev environment.</summary>
    public static async Task<Laboratory> OpenAsync(LocalSettings settings)
    {
        var client = await ConnectAsync(settings, settings.Require("DUCTAPE_ACCESS_KEY")).ConfigureAwait(false);
        return new Laboratory(settings, client);
    }

    /// <summary>Opens a client with any key, for the experiments on key scoping.</summary>
    public static async Task<DuctapeClient> ConnectAsync(LocalSettings settings, string key) =>
        await DuctapeClient.CreateAsync(
            key,
            settings.Require("DUCTAPE_PRODUCT"),
            Env,
            redisUrl: settings.Require("REDIS_URL"),
            runtimeSync: new RuntimeSyncOptions(false)).ConfigureAwait(false);

    /// <summary>Options that start with the product and environment.</summary>
    public Dictionary<string, object?> Target(params (string Key, object? Value)[] extra)
    {
        var options = new Dictionary<string, object?> { ["product"] = Product, ["env"] = Env };
        foreach (var (key, value) in extra)
        {
            options[key] = value;
        }

        return options;
    }

    /// <summary>A label no other run uses.</summary>
    public static string Unique(string label) => $"{label}_{Guid.NewGuid():N}"[..(label.Length + 11)];

    /// <summary>Runs an experiment and saves its report to <c>docs/results</c>.</summary>
    public async Task RunAsync(string id, string title, Func<Laboratory, Experiment, Task> body)
    {
        var experiment = new Experiment(id, title);
        await body(this, experiment).ConfigureAwait(false);
        var version = typeof(DuctapeClient).Assembly.GetName().Version?.ToString(3) ?? "unknown";
        experiment.Save(Path.Combine(Settings.Repository, "docs", "results"), version);
    }
}
