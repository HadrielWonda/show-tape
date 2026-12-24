namespace ShowTape.Ledger.Accounts;

/// <summary>One account of the shop's books.</summary>
public sealed record Account
{
    private Account(string code) => Code = code;

    /// <summary>What the payment provider owes us: charged, not yet paid out.</summary>
    public static Account ProviderClearing { get; } = new("provider_clearing");

    /// <summary>Income from orders.</summary>
    public static Account Sales { get; } = new("sales");

    /// <summary>Money given back to buyers.</summary>
    public static Account Refunds { get; } = new("refunds");

    /// <summary>The code stored with every posting.</summary>
    public string Code { get; }

    /// <inheritdoc />
    public override string ToString() => Code;
}
