using System.Text;
using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Commerce;

/// <summary>P2-storage: Cloudinary, registered by the TypeScript experiment, used from the C# SDK.</summary>
internal static class StorageExperiment
{
    private static readonly TimeSpan LinkLife = TimeSpan.FromSeconds(5);

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var storage = lab.Client.Storage;
        using var http = new HttpClient();
        var name = $"{Laboratory.Unique("receipt")}.txt";
        Dictionary<string, object?> At(params (string Key, object? Value)[] extra) => lab.Target([("storage", "showtape_cloudinary"), .. extra]);
        Task UploadAsync(string file, string content) =>
            storage.UploadAsync(At(("fileName", file), ("buffer", Encoding.UTF8.GetBytes(content)), ("mimeType", "text/plain"))!);
        async Task<string> ReadAsync(string file)
        {
            var result = await storage.DownloadAsync(At(("fileName", file))!);
            return result["data"] is byte[] bytes ? Encoding.UTF8.GetString(bytes) : Json.Of(result);
        }

        var isSupported = false;
        await experiment.CheckAsync("Cloudinary, which the TypeScript SDK supports, can be used", "storage.testConnection storage.upload", async () =>
        {
            await UploadAsync($"{Laboratory.Unique("probe")}.txt", "probe");
            isSupported = true;
            return "uploaded";
        });
        if (!isSupported)
        {
            return;
        }

        await experiment.CheckAsync("the download is byte for byte what was uploaded", "storage.upload storage.download", async () =>
        {
            await UploadAsync(name, "Total: NGN 3000.00");
            var received = await ReadAsync(name);
            Claim.Holds(received == "Total: NGN 3000.00", received);
            return "identical";
        });
        await experiment.CheckAsync(
            $"a signed URL for {LinkLife.TotalSeconds} s stops working after it",
            "storage.getSignedUrl",
            async () =>
            {
                var signed = await storage.GetSignedUrlAsync(At(("fileName", name), ("expiresIn", (int)LinkLife.TotalSeconds))!);
                var url = new Uri(Json.Text(signed, "url"));
                using var before = await http.GetAsync(url);
                await Task.Delay(LinkLife + TimeSpan.FromSeconds(3));
                using var after = await http.GetAsync(url);
                var seen = $"HTTP {(int)before.StatusCode} at once, {(int)after.StatusCode} after expiry";
                Claim.Holds(before.IsSuccessStatusCode && !after.IsSuccessStatusCode, seen);
                return seen;
            },
            security: true);
        await experiment.CheckAsync("two files that differ only in extension stay two files", "storage.upload storage.download", async () =>
        {
            var file = Laboratory.Unique("report");
            await UploadAsync($"{file}.txt", "content of txt");
            await UploadAsync($"{file}.csv", "content of csv");
            var received = await ReadAsync($"{file}.txt");
            Claim.Holds(received == "content of txt", $"the .txt file now holds \"{received}\"");
            return "both kept";
        });
    }
}
