using System.Text.Json;
using Ductape.Sdk.Database;

namespace ShowTape.Payments.Ductape;

/// <summary>Runs SQL on a Ductape database and owns the payment tables.</summary>
/// <remarks>
/// Ductape.Sdk 0.2.5 sends every call down one connection, and two calls at once break it for good.
/// So calls queue here: share one instance per process, and use the database service for nothing else at the same time.
/// </remarks>
/// <param name="database">The SDK's database service (<c>client.Database</c>).</param>
/// <param name="target">The product and environment.</param>
/// <param name="tag">The database's tag.</param>
/// <param name="tables">The table names.</param>
public sealed class PaymentDatabase(DatabaseService database, DuctapeTarget target, string tag, PaymentTables tables) : IDisposable
{
    private readonly SemaphoreSlim _turn = new(1, 1);

    /// <summary>The table names.</summary>
    public PaymentTables Tables { get; } = tables;

    /// <summary>Connects and creates the tables that are missing.</summary>
    public async Task PrepareAsync(CancellationToken cancellationToken = default)
    {
        await Task.Run(() => database.Connect(target.With(("database", tag))), cancellationToken).ConfigureAwait(false);
        string[] statements =
        [
            $"CREATE TABLE IF NOT EXISTS {Tables.Journal} (entry_id text NOT NULL, line int NOT NULL, account text NOT NULL, side text NOT NULL CHECK (side IN ('Debit', 'Credit')), amount bigint NOT NULL CHECK (amount > 0), currency char(3) NOT NULL, posted_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (entry_id, line))",
            $"CREATE TABLE IF NOT EXISTS {Tables.Claims} (reference text PRIMARY KEY, amount bigint NOT NULL CHECK (amount > 0), refunded bigint NOT NULL DEFAULT 0 CHECK (refunded BETWEEN 0 AND amount), currency char(3) NOT NULL, touched_at timestamptz NOT NULL DEFAULT now())",
            $"CREATE TABLE IF NOT EXISTS {Tables.Refunds} (reference text NOT NULL REFERENCES {Tables.Claims}, refund_id text NOT NULL, amount bigint NOT NULL CHECK (amount > 0), PRIMARY KEY (reference, refund_id))",
        ];
        foreach (var statement in statements)
        {
            await QueryAsync(statement, [], cancellationToken).ConfigureAwait(false);
        }
    }

    /// <summary>Drops the tables, for experiments that made their own.</summary>
    public Task DropAsync(CancellationToken cancellationToken = default) =>
        QueryAsync($"DROP TABLE IF EXISTS {Tables.Refunds}, {Tables.Claims}, {Tables.Journal}", [], cancellationToken);

    /// <inheritdoc />
    public void Dispose() => _turn.Dispose();

    /// <summary>Runs one statement and returns its rows. The SDK's database calls block, so they run on the pool.</summary>
    internal async Task<IReadOnlyList<JsonElement>> QueryAsync(string sql, IReadOnlyList<object?> values, CancellationToken cancellationToken)
    {
        var options = target.With(("database", tag), ("query", sql), ("params", values.ToList()));
        await _turn.WaitAsync(cancellationToken).ConfigureAwait(false);
        try
        {
            // Not cancelled halfway: the next call must not start while this one still uses the connection.
            var result = await Task.Run(() => database.Raw(options), CancellationToken.None).ConfigureAwait(false);
            return result.TryGetValue("data", out var rows) ? [.. JsonSerializer.SerializeToElement(rows).EnumerateArray()] : [];
        }
        finally
        {
            _turn.Release();
        }
    }
}
