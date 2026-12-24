namespace ShowTape.Ledger.Entries;

/// <summary>Names the business fact an entry records, so recording the same fact twice is detectable.</summary>
public sealed record EntryId
{
    /// <summary>Creates an id.</summary>
    /// <param name="value">Text that is the same every time the same fact is recorded.</param>
    /// <exception cref="ArgumentException">When it is blank.</exception>
    public EntryId(string value)
    {
        ArgumentException.ThrowIfNullOrWhiteSpace(value);
        Value = value;
    }

    /// <summary>The id as text.</summary>
    public string Value { get; }

    /// <inheritdoc />
    public override string ToString() => Value;
}
