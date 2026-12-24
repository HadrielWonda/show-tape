namespace ShowTape.Payments;

/// <summary>Our reference for one order's payment, shared with the provider.</summary>
public sealed record PaymentReference
{
    /// <summary>Creates a reference.</summary>
    /// <param name="value">Letters, digits, <c>_</c>, <c>-</c>, <c>.</c> or <c>=</c>, which is what Paystack accepts.</param>
    /// <exception cref="ArgumentException">When it is empty or holds anything else.</exception>
    public PaymentReference(string value)
    {
        ArgumentException.ThrowIfNullOrEmpty(value);
        if (!value.All(character => char.IsAsciiLetterOrDigit(character) || "_-.=".Contains(character, StringComparison.Ordinal)))
        {
            throw new ArgumentException($"'{value}' has characters a payment reference cannot have.", nameof(value));
        }

        Value = value;
    }

    /// <summary>The reference as text.</summary>
    public string Value { get; }

    /// <inheritdoc />
    public override string ToString() => Value;
}
