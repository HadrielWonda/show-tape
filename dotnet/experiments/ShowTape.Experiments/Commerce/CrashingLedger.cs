using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;
using ShowTape.Ledger.Interfaces;

namespace ShowTape.Experiments.Commerce;

/// <summary>A ledger whose process dies just before it posts, for the crash experiment.</summary>
internal sealed class CrashingLedger(ILedger inner) : ILedger
{
    /// <inheritdoc />
    public Task<bool> PostAsync(JournalEntry entry, CancellationToken cancellationToken = default) =>
        throw new IOException("simulated crash after the charge");

    /// <inheritdoc />
    public Task<bool> ContainsAsync(EntryId id, CancellationToken cancellationToken = default) => inner.ContainsAsync(id, cancellationToken);

    /// <inheritdoc />
    public Task<long> BalanceAsync(Account account, Currency currency, CancellationToken cancellationToken = default) => inner.BalanceAsync(account, currency, cancellationToken);
}
