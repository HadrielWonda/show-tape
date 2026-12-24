using System.Collections.Concurrent;
using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;
using ShowTape.Ledger.Interfaces;

namespace ShowTape.Payments.Tests.Fakes;

/// <summary>A ledger in memory that can crash before posting.</summary>
internal sealed class InMemoryLedger : ILedger
{
    private readonly ConcurrentDictionary<EntryId, JournalEntry> _entries = new();

    public bool CrashOnPost { get; set; }

    public int Count => _entries.Count;

    public Task<bool> PostAsync(JournalEntry entry, CancellationToken cancellationToken = default) =>
        CrashOnPost ? throw new IOException("crashed before posting") : Task.FromResult(_entries.TryAdd(entry.Id, entry));

    public Task<bool> ContainsAsync(EntryId id, CancellationToken cancellationToken = default) => Task.FromResult(_entries.ContainsKey(id));

    public Task<long> BalanceAsync(Account account, Currency currency, CancellationToken cancellationToken = default) =>
        Task.FromResult(_entries.Values
            .SelectMany(entry => entry.Postings)
            .Where(posting => posting.Account == account && posting.Amount.Currency == currency)
            .Sum(posting => posting.Side == EntrySide.Debit ? posting.Amount.MinorUnits : -posting.Amount.MinorUnits));
}
