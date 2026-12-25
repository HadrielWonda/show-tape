using System.Diagnostics;
using System.Net.Http.Json;
using System.Text.Json;

namespace ShowTape.Experiments.Support;

/// <summary>The mock providers in <c>mocks/</c>, run as a child process on their fixed ports.</summary>
internal sealed class MockProviders : IDisposable
{
    private static readonly TimeSpan StartLimit = TimeSpan.FromSeconds(20);
    private static readonly TimeSpan PollInterval = TimeSpan.FromMilliseconds(200);

    private readonly HttpClient _http = new();
    private readonly Process _process;
    private bool _isDisposed;

    private MockProviders(Process process) => _process = process;

    /// <summary>Starts the mocks and waits until they answer.</summary>
    /// <exception cref="InvalidOperationException">When the ports are taken or they do not start in time.</exception>
    public static async Task<MockProviders> StartAsync(string repository)
    {
        var start = new ProcessStartInfo("node", ["--import", "tsx", "mocks/src/cli/start-mocks.ts"])
        {
            WorkingDirectory = repository,
            RedirectStandardOutput = true,
        };
        var mocks = new MockProviders(Process.Start(start) ?? throw new InvalidOperationException("node did not start."));
        var clock = Stopwatch.StartNew();
        while (!await mocks.IsReadyAsync().ConfigureAwait(false))
        {
            if (mocks._process.HasExited || clock.Elapsed > StartLimit)
            {
                mocks.Dispose();
                throw new InvalidOperationException("The mocks did not start; is another copy running?");
            }

            await Task.Delay(PollInterval).ConfigureAwait(false);
        }

        return mocks;
    }

    /// <summary>Sets the email provider's faults, replacing any others; none clears them.</summary>
    public async Task InjectEmailAsync(params object[] rules)
    {
        using var answer = await _http.PostAsJsonAsync($"{Url(ProviderPort.EmailPrimary)}/__faults", new { rules }).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
    }

    /// <summary>The emails that mention a text, whether they came over HTTP or SMTP.</summary>
    public async Task<IReadOnlyList<string>> EmailsAsync(string text)
    {
        var ledger = await LedgerAsync(ProviderPort.EmailPrimary).ConfigureAwait(false);
        return [.. ledger.GetProperty("effects").EnumerateArray().Select(effect => effect.GetRawText()).Where(effect => effect.Contains(text, StringComparison.Ordinal))];
    }

    /// <summary>When the email provider received each request mentioning a text, in milliseconds.</summary>
    public async Task<IReadOnlyList<long>> EmailRequestTimesAsync(string text)
    {
        var ledger = await LedgerAsync(ProviderPort.EmailPrimary).ConfigureAwait(false);
        return [.. ledger.GetProperty("calls").EnumerateArray().Where(call => call.GetRawText().Contains(text, StringComparison.Ordinal)).Select(call => call.GetProperty("at").GetInt64())];
    }

    /// <summary>Sets Paystack's faults, replacing any others; none clears them.</summary>
    public async Task InjectAsync(params object[] rules)
    {
        using var answer = await _http.PostAsJsonAsync($"{Url(ProviderPort.Paystack)}/__faults", new { rules }).ConfigureAwait(false);
        answer.EnsureSuccessStatusCode();
    }

    /// <summary>What really happened at Paystack: the amounts of one kind of side effect, in order, for one reference or for all.</summary>
    public async Task<IReadOnlyList<long>> EffectsAsync(string kind, string? reference = null)
    {
        var ledger = await LedgerAsync().ConfigureAwait(false);
        return
        [
            .. ledger.GetProperty("effects").EnumerateArray()
                .Where(effect => Json.Text(effect, "kind") == kind && (reference is null || Json.Text(effect, "reference") == reference))
                .Select(effect => effect.GetProperty("detail").GetProperty("amount").GetInt64()),
        ];
    }

    /// <summary>When Paystack received each charge request naming a reference, in milliseconds.</summary>
    public async Task<IReadOnlyList<long>> ChargeTimesAsync(string reference)
    {
        var ledger = await LedgerAsync().ConfigureAwait(false);
        return
        [
            .. ledger.GetProperty("calls").EnumerateArray()
                .Where(call => Json.Text(call, "path") == "/charge" && Json.Text(call, "body", "reference") == reference)
                .Select(call => call.GetProperty("at").GetInt64()),
        ];
    }

    /// <inheritdoc />
    public void Dispose()
    {
        if (_isDisposed)
        {
            return;
        }

        _isDisposed = true;
        if (!_process.HasExited)
        {
            _process.Kill(entireProcessTree: true);
        }

        _process.Dispose();
        _http.Dispose();
    }

    private static string Url(ProviderPort port) => $"http://127.0.0.1:{(int)port}";

    private async Task<JsonElement> LedgerAsync(ProviderPort port = ProviderPort.Paystack) =>
        await _http.GetFromJsonAsync<JsonElement>($"{Url(port)}/__ledger").ConfigureAwait(false);

    private async Task<bool> IsReadyAsync()
    {
        try
        {
            using var answer = await _http.GetAsync($"{Url(ProviderPort.SmsBackup)}/__ledger").ConfigureAwait(false);
            return answer.IsSuccessStatusCode && !_process.HasExited;
        }
        catch (HttpRequestException)
        {
            return false;
        }
    }
}
