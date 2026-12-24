using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;
using ShowTape.Ledger.Interfaces;

namespace ShowTape.Payments.Ductape;

/// <summary>The ledger in Postgres, through Ductape. An entry's lines go in with one statement, so it is whole or absent.</summary>
/// <param name="database">The payment tables.</param>
public sealed class DuctapeLedger(PaymentDatabase database) : ILedger
{
    private const int ColumnCount = 6;

    /// <inheritdoc />
    public async Task<bool> PostAsync(JournalEntry entry, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(entry);
        var lines = entry.Postings.Select((_, line) => $"({string.Join(", ", Enumerable.Range((line * ColumnCount) + 1, ColumnCount).Select(index => $"${index}"))})");
        var values = entry.Postings.SelectMany((posting, line) => new object?[]
        {
            entry.Id.Value, line, posting.Account.Code, posting.Side.ToString(), posting.Amount.MinorUnits, posting.Amount.Currency.Code,
        });
        var added = await database.QueryAsync(
            $"INSERT INTO {database.Tables.Journal} (entry_id, line, account, side, amount, currency) VALUES {string.Join(", ", lines)} ON CONFLICT DO NOTHING RETURNING line",
            [.. values],
            cancellationToken).ConfigureAwait(false);
        return added.Count > 0;
    }

    /// <inheritdoc />
    public async Task<bool> ContainsAsync(EntryId id, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(id);
        var found = await database.QueryAsync($"SELECT 1 AS found FROM {database.Tables.Journal} WHERE entry_id = $1 LIMIT 1", [id.Value], cancellationToken).ConfigureAwait(false);
        return found.Count > 0;
    }

    /// <inheritdoc />
    public async Task<long> BalanceAsync(Account account, Currency currency, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(account);
        ArgumentNullException.ThrowIfNull(currency);
        var rows = await database.QueryAsync(
            $"SELECT coalesce(sum(CASE side WHEN 'Debit' THEN amount ELSE -amount END), 0)::bigint AS balance FROM {database.Tables.Journal} WHERE account = $1 AND currency = $2",
            [account.Code, currency.Code],
            cancellationToken).ConfigureAwait(false);
        return rows[0].GetProperty("balance").GetInt64();
    }
}
