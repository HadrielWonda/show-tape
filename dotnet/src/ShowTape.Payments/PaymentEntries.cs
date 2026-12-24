using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;

namespace ShowTape.Payments;

/// <summary>How payments and refunds are written in the books.</summary>
public static class PaymentEntries
{
    /// <summary>The id of a payment's charge entry.</summary>
    public static EntryId ChargeId(PaymentReference reference) => new($"charge:{reference}");

    /// <summary>The id of a refund's entry.</summary>
    public static EntryId RefundId(Refund refund)
    {
        ArgumentNullException.ThrowIfNull(refund);
        return new($"refund:{refund.Payment}:{refund.Id}");
    }

    /// <summary>A charge: the provider owes us the money, and we made a sale.</summary>
    public static JournalEntry Charge(PaymentReference reference, Money amount) =>
        new(ChargeId(reference), Posting.Debit(Account.ProviderClearing, amount), Posting.Credit(Account.Sales, amount));

    /// <summary>A refund: the provider owes us less, and we gave money back.</summary>
    public static JournalEntry Refund(Refund refund)
    {
        ArgumentNullException.ThrowIfNull(refund);
        return new(RefundId(refund), Posting.Debit(Account.Refunds, refund.Amount), Posting.Credit(Account.ProviderClearing, refund.Amount));
    }
}
