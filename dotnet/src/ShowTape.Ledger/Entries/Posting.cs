using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;

namespace ShowTape.Ledger.Entries;

/// <summary>One line of an entry: an amount on one side of one account.</summary>
/// <param name="Account">The account.</param>
/// <param name="Side">Debit or credit.</param>
/// <param name="Amount">How much.</param>
public sealed record Posting(Account Account, EntrySide Side, Money Amount)
{
    /// <summary>A debit.</summary>
    public static Posting Debit(Account account, Money amount) => new(account, EntrySide.Debit, amount);

    /// <summary>A credit.</summary>
    public static Posting Credit(Account account, Money amount) => new(account, EntrySide.Credit, amount);
}
