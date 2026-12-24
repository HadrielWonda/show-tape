namespace ShowTape.Payments.Ductape;

/// <summary>The names of the payment tables. They go into SQL text, so only safe identifiers are accepted.</summary>
public sealed record PaymentTables
{
    /// <summary>Names the tables.</summary>
    /// <param name="prefix">Lower-case letters, digits and underscores.</param>
    /// <exception cref="ArgumentException">When the prefix holds anything else.</exception>
    public PaymentTables(string prefix)
    {
        ArgumentException.ThrowIfNullOrEmpty(prefix);
        if (!prefix.All(character => char.IsAsciiLetterLower(character) || char.IsAsciiDigit(character) || character == '_'))
        {
            throw new ArgumentException($"'{prefix}' is not a safe table prefix.", nameof(prefix));
        }

        (Journal, Claims, Refunds) = ($"{prefix}_journal", $"{prefix}_claims", $"{prefix}_refunds");
    }

    /// <summary>Ledger postings.</summary>
    public string Journal { get; }

    /// <summary>One row per claimed payment.</summary>
    public string Claims { get; }

    /// <summary>One row per reserved refund.</summary>
    public string Refunds { get; }
}
