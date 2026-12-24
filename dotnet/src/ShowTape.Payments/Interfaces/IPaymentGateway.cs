using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Exceptions;

namespace ShowTape.Payments.Interfaces;

/// <summary>The payment provider.</summary>
public interface IPaymentGateway
{
    /// <summary>Takes the money. The provider does not deduplicate, so a second call is a second charge.</summary>
    /// <exception cref="PaymentDeclinedException">When it refuses.</exception>
    /// <exception cref="GatewayUnavailableException">When the outcome is unknown.</exception>
    Task ChargeAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default);

    /// <summary>What the provider charged for a reference, or null when it charged nothing.</summary>
    /// <exception cref="GatewayUnavailableException">When it cannot say.</exception>
    Task<Money?> FindChargeAsync(PaymentReference reference, CancellationToken cancellationToken = default);

    /// <summary>Gives money back.</summary>
    /// <exception cref="PaymentDeclinedException">When it refuses.</exception>
    /// <exception cref="GatewayUnavailableException">When the outcome is unknown.</exception>
    Task RefundAsync(Refund refund, CancellationToken cancellationToken = default);
}
