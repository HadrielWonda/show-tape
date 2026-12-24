namespace ShowTape.Ledger.Amounts;

/// <summary>An ISO 4217 currency code, such as <c>NGN</c>.</summary>
public sealed record Currency
{
    private const int CodeLength = 3;

    /// <summary>Creates a currency from its code.</summary>
    /// <param name="code">Three capital letters.</param>
    /// <exception cref="ArgumentException">When the code is anything else.</exception>
    public Currency(string code)
    {
        ArgumentNullException.ThrowIfNull(code);
        if (code.Length != CodeLength || !code.All(char.IsAsciiLetterUpper))
        {
            throw new ArgumentException($"'{code}' is not a three-letter currency code.", nameof(code));
        }

        Code = code;
    }

    /// <summary>Nigerian naira.</summary>
    public static Currency Naira { get; } = new("NGN");

    /// <summary>The three-letter code.</summary>
    public string Code { get; }

    /// <inheritdoc />
    public override string ToString() => Code;
}
