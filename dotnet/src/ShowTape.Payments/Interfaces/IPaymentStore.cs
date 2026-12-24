using ShowTape.Ledger.Amounts;

namespace ShowTape.Payments.Interfaces;

/// <summary>Claims that let one caller at a time act on a payment. Every method is atomic.</summary>
public interface IPaymentStore
{
    /// <summary>Claims a payment before it is charged.</summary>
    /// <returns>False when it was already claimed.</returns>
    Task<bool> TryClaimAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default);

    /// <summary>Takes over a claim nobody has touched for a while, for recovery after a crash.</summary>
    /// <returns>The claimed amount, or null when there is no claim that old.</returns>
    Task<Money?> TryTakeOverAsync(PaymentReference reference, TimeSpan idleFor, CancellationToken cancellationToken = default);

    /// <summary>Drops a claim whose charge was declined, so the buyer can try again.</summary>
    Task ReleaseAsync(PaymentReference reference, CancellationToken cancellationToken = default);

    /// <summary>Sets a refund's amount aside.</summary>
    /// <returns>False when the id was used, the currency differs, or less than the amount is left.</returns>
    Task<bool> TryReserveRefundAsync(Refund refund, CancellationToken cancellationToken = default);

    /// <summary>Undoes a reservation whose refund was declined.</summary>
    Task ReleaseRefundAsync(Refund refund, CancellationToken cancellationToken = default);
}
