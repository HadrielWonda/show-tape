namespace ShowTape.Ledger.Amounts;

/// <summary>A positive amount in a currency's smallest unit (kobo for naira), so no rounding ever happens.</summary>
public sealed record Money
{
    /// <summary>Creates an amount.</summary>
    /// <param name="minorUnits">The amount in the smallest unit; more than zero.</param>
    /// <param name="currency">The currency.</param>
    /// <exception cref="ArgumentOutOfRangeException">When the amount is zero or less.</exception>
    public Money(long minorUnits, Currency currency)
    {
        ArgumentOutOfRangeException.ThrowIfNegativeOrZero(minorUnits);
        ArgumentNullException.ThrowIfNull(currency);
        MinorUnits = minorUnits;
        Currency = currency;
    }

    /// <summary>The amount in the smallest unit.</summary>
    public long MinorUnits { get; }

    /// <summary>The currency.</summary>
    public Currency Currency { get; }

    /// <inheritdoc />
    public override string ToString() => $"{MinorUnits} {Currency} (minor units)";
}
