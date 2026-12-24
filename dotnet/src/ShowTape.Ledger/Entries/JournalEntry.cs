namespace ShowTape.Ledger.Entries;

/// <summary>A business fact as postings. It cannot exist unless its debits equal its credits.</summary>
public sealed class JournalEntry
{
    /// <summary>Creates a balanced entry.</summary>
    /// <param name="id">What the entry records.</param>
    /// <param name="postings">Its lines, all in one currency.</param>
    /// <exception cref="UnbalancedEntryException">When it is empty, mixes currencies or does not balance.</exception>
    public JournalEntry(EntryId id, params IReadOnlyList<Posting> postings)
    {
        ArgumentNullException.ThrowIfNull(id);
        ArgumentNullException.ThrowIfNull(postings);
        if (postings.Select(posting => posting.Amount.Currency).Distinct().Count() != 1)
        {
            throw new UnbalancedEntryException($"Entry {id} needs postings in exactly one currency.");
        }

        var (debits, credits) = (Total(postings, EntrySide.Debit), Total(postings, EntrySide.Credit));
        if (debits != credits)
        {
            throw new UnbalancedEntryException($"Entry {id} has debits of {debits} and credits of {credits}.");
        }

        Id = id;
        Postings = [.. postings];
    }

    /// <summary>What the entry records.</summary>
    public EntryId Id { get; }

    /// <summary>Its lines.</summary>
    public IReadOnlyList<Posting> Postings { get; }

    private static long Total(IEnumerable<Posting> postings, EntrySide side) =>
        postings.Where(posting => posting.Side == side).Sum(posting => posting.Amount.MinorUnits);
}
