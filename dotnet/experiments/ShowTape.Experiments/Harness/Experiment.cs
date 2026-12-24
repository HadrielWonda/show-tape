using System.Diagnostics;
using System.Text.Encodings.Web;
using System.Text.Json;

namespace ShowTape.Experiments.Harness;

/// <summary>Runs checks one after another and records each; one failing check never stops the rest.</summary>
internal sealed class Experiment(string id, string title)
{
    private static readonly TimeSpan TimeLimit = TimeSpan.FromSeconds(30);

    private static readonly JsonSerializerOptions Format = new(JsonSerializerDefaults.Web)
    {
        WriteIndented = true,
        NewLine = "\n",
        Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping,
        DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull,
    };

    private readonly List<CheckResult> _results = [];
    private readonly HashSet<CheckResult> _sensitive = [];

    /// <summary>Runs one check and records its verdict.</summary>
    /// <param name="name">The claim, in words.</param>
    /// <param name="operations">Matrix operations it calls, separated by spaces.</param>
    /// <param name="run">Returns the evidence, or throws.</param>
    /// <param name="security">A failure would be a vulnerability: keep it out of the public report.</param>
    public async Task CheckAsync(string name, string operations, Func<Task<string>> run, bool security = false)
    {
        var clock = Stopwatch.StartNew();
        var (verdict, evidence) = await MeasureAsync(run).ConfigureAwait(false);
        var result = new CheckResult(name, operations.Split(' '), verdict, evidence, clock.ElapsedMilliseconds);
        _results.Add(result);
        if (security && verdict != "pass")
        {
            _sensitive.Add(result);
        }

        Console.Error.WriteLine($"{verdict.ToUpperInvariant(),-7} {name}\n        {evidence}");
    }

    /// <summary>
    /// Writes <c>&lt;id&gt;.dotnet.json</c> without failed security checks, and the full report to the
    /// git-ignored <c>private</c> subfolder when there are any.
    /// </summary>
    public void Save(string folder, string sdkVersion)
    {
        var ranAt = DateTimeOffset.UtcNow.ToString("O", System.Globalization.CultureInfo.InvariantCulture);
        var report = new ExperimentReport(id, title, "dotnet", sdkVersion, ranAt, _results);
        if (_sensitive.Count == 0)
        {
            Write(folder, report);
        }
        else
        {
            CheckResult[] open = [.. _results.Where(result => !_sensitive.Contains(result))];
            Write(folder, report with { Checks = open, Withheld = _sensitive.Count });
            Write(Path.Combine(folder, "private"), report);
        }

        Console.Error.WriteLine($"\n{id}: {_results.Count(check => check.Verdict == "pass")}/{_results.Count} passed (dotnet)\n");
    }

    private static void Write(string folder, ExperimentReport report)
    {
        Directory.CreateDirectory(folder);
        File.WriteAllText(Path.Combine(folder, $"{report.Id}.dotnet.json"), JsonSerializer.Serialize(report, Format) + "\n");
    }

    private static async Task<(string Verdict, string Evidence)> MeasureAsync(Func<Task<string>> run)
    {
        try
        {
            // Task.Run: several SDK calls block, and a blocked check must still hit its time limit.
            var evidence = await Task.Run(run).WaitAsync(TimeLimit).ConfigureAwait(false);
            return ("pass", Redaction.Clean(evidence));
        }
        catch (CheckBlockedException reason)
        {
            return ("blocked", Redaction.Clean(reason.Message));
        }
        catch (ClaimFailedException observed)
        {
            return ("fail", Redaction.Clean(observed.Message));
        }
        catch (Exception error)
        {
            return ("fail", Redaction.Describe(error));
        }
    }
}
