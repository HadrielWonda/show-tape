using Ductape.Sdk.Secrets;
using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>E12: secrets scoped per environment, through the C# SDK.</summary>
internal static class SecretsExperiment
{
    private const string Value = "not-a-real-secret";

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var secrets = lab.Client.Secrets;
        var key = Laboratory.Unique("SHOWTAPE_E12").ToUpperInvariant();
        var reference = $"$Secret{{{key}}}";

        string Resolve(string text, ResolveSecretsOptions options) => secrets.ResolveString(text, options).Value ?? string.Empty;
        string ResolveOrRefusal(string text, ResolveSecretsOptions options)
        {
            try
            {
                return Resolve(text, options);
            }
            catch (Exception error)
            {
                return Redaction.Describe(error);
            }
        }

        async Task<string> Unresolvable(string suffix, string field, object restriction, ResolveSecretsOptions options)
        {
            var name = key + suffix;
            await secrets.CreateAsync(new Dictionary<string, object?> { ["key"] = name, ["value"] = Value, [field] = restriction });
            var answer = ResolveOrRefusal($"$Secret{{{name}}}", options);
            await secrets.DeleteAsync(name);
            Claim.Holds(answer != Value, $"it resolved although {field} forbids it");
            return answer;
        }

        await experiment.CheckAsync("a secret can be created, listed and found", "secrets.create secrets.exists secrets.list", async () =>
        {
            await secrets.CreateAsync(new Dictionary<string, object?> { ["key"] = key, ["value"] = Value, ["description"] = "ShowTape E12", ["envs"] = new List<string> { "stg" } });
            var listed = (await secrets.FetchAllAsync()).Any(secret => Json.Text(secret, "key") == key);
            Claim.Holds(await secrets.ExistsAsync(key) && listed, $"listed {listed}");
            return "exists and listed";
        });
        await experiment.CheckAsync("a stg-only secret resolves in stg", "secrets.resolve", () =>
        {
            var answer = Resolve(reference, new ResolveSecretsOptions(null, "stg"));
            Claim.Holds(answer == Value, "not resolved to its value");
            return Task.FromResult("resolved to its value");
        });
        await experiment.CheckAsync("E12: a stg-only secret does not resolve in dev", "secrets.resolve", () =>
        {
            var answer = ResolveOrRefusal(reference, new ResolveSecretsOptions(null, Laboratory.Env));
            Claim.Holds(answer != Value, "the stg secret resolved in dev");
            return Task.FromResult(answer);
        }, security: true);
        await experiment.CheckAsync("an expired secret does not resolve", "secrets.create secrets.resolve", () =>
            Unresolvable("_EXPIRED", "expires_at", DateTimeOffset.UtcNow.AddHours(-1).ToUnixTimeSeconds(), ResolveSecretsOptions.Empty), security: true);
        await experiment.CheckAsync("a secret scoped to one app does not resolve for another", "secrets.create secrets.resolve", () =>
            Unresolvable("_SCOPED", "scope", new List<string> { "some_app" }, new ResolveSecretsOptions("other_app", null)), security: true);
        await experiment.CheckAsync("a revoked secret no longer resolves", "secrets.revoke secrets.resolve", async () =>
        {
            await secrets.RevokeAsync(key);
            var answer = ResolveOrRefusal(reference, new ResolveSecretsOptions(null, "stg"));
            Claim.Holds(answer != Value, "the revoked secret still resolved");
            return answer;
        }, security: true);
        await experiment.CheckAsync("delete removes it", "secrets.delete secrets.exists", async () =>
        {
            await secrets.DeleteAsync(key);
            Claim.Holds(!await secrets.ExistsAsync(key), "still exists after delete");
            return "gone";
        });
        await experiment.CheckAsync("E12: a publishable key cannot create a resource", "secrets.create", () =>
            Claim.RefusedAsync(
                async () =>
                {
                    var client = await Laboratory.ConnectAsync(lab.Settings, lab.Settings.Require("DUCTAPE_PUBLISHABLE_KEY"));
                    await client.Secrets.CreateAsync(new Dictionary<string, object?> { ["key"] = key + "_PUB", ["value"] = Value });
                },
                "secrets.create with the publishable key"), security: true);
    }
}
