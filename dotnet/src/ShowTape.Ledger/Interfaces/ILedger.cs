using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;

namespace ShowTape.Ledger.Interfaces;

/// <summary>The books. Entries are only ever added.</summary>
public interface ILedger
{
    /// <summary>Records an entry, whole or not at all.</summary>
    /// <returns>False when an entry with the same id is already there; nothing changes then.</returns>
    Task<bool> PostAsync(JournalEntry entry, CancellationToken cancellationToken = default);

    /// <summary>Whether an entry with this id is recorded.</summary>
    Task<bool> ContainsAsync(EntryId id, CancellationToken cancellationToken = default);

    /// <summary>An account's debits minus its credits, in the currency's smallest unit.</summary>
    Task<long> BalanceAsync(Account account, Currency currency, CancellationToken cancellationToken = default);
}
