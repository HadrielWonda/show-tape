using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Interfaces;
using ShowTape.Payments.Exceptions;
using ShowTape.Payments.Interfaces;

namespace ShowTape.Payments;

/// <summary>
/// Charges and refunds each payment once, whatever fails. The claim is written before the provider
/// is called and the ledger entry after, so a crash in between leaves a claim for <see cref="ResumeAsync"/>.
/// </summary>
/// <param name="gateway">The provider.</param>
/// <param name="store">The claims.</param>
/// <param name="ledger">The books.</param>
public sealed class PaymentService(IPaymentGateway gateway, IPaymentStore store, ILedger ledger)
{
    /// <summary>Charges a payment and records it. Paying again for a recorded payment does nothing.</summary>
    /// <exception cref="PaymentInProgressException">When another call holds the claim.</exception>
    /// <exception cref="PaymentDeclinedException">When the provider refuses; the payment can be tried again.</exception>
    /// <exception cref="GatewayUnavailableException">When the outcome is unknown; use <see cref="ResumeAsync"/>.</exception>
    public async Task PayAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default)
    {
        if (await ledger.ContainsAsync(PaymentEntries.ChargeId(reference), cancellationToken).ConfigureAwait(false))
        {
            return;
        }

        if (!await store.TryClaimAsync(reference, amount, cancellationToken).ConfigureAwait(false))
        {
            throw new PaymentInProgressException($"Payment {reference} is already claimed.");
        }

        await ChargeAsync(reference, amount, cancellationToken).ConfigureAwait(false);
        await ledger.PostAsync(PaymentEntries.Charge(reference, amount), cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Finishes a payment that was claimed and never recorded, charging only if the provider has no charge.</summary>
    /// <param name="reference">The payment.</param>
    /// <param name="idleFor">How long the claim must have been untouched: longer than any call can still be running.</param>
    /// <param name="cancellationToken">Stops waiting.</param>
    /// <exception cref="PaymentInProgressException">When there is no claim that old.</exception>
    public async Task ResumeAsync(PaymentReference reference, TimeSpan idleFor, CancellationToken cancellationToken = default)
    {
        if (await ledger.ContainsAsync(PaymentEntries.ChargeId(reference), cancellationToken).ConfigureAwait(false))
        {
            return;
        }

        var amount = await store.TryTakeOverAsync(reference, idleFor, cancellationToken).ConfigureAwait(false)
            ?? throw new PaymentInProgressException($"Payment {reference} has no claim older than {idleFor}.");
        if (!await IsChargedAsync(reference, amount, cancellationToken).ConfigureAwait(false))
        {
            await ChargeAsync(reference, amount, cancellationToken).ConfigureAwait(false);
        }

        await ledger.PostAsync(PaymentEntries.Charge(reference, amount), cancellationToken).ConfigureAwait(false);
    }

    /// <summary>Refunds all or part of a recorded payment. Repeating a recorded refund does nothing.</summary>
    /// <exception cref="RefundRefusedException">When the payment is not recorded, the id is in use, or too little is left.</exception>
    /// <exception cref="PaymentDeclinedException">When the provider refuses.</exception>
    /// <exception cref="GatewayUnavailableException">When the outcome is unknown; the amount stays reserved for a person to check.</exception>
    public async Task RefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(refund);
        if (await ledger.ContainsAsync(PaymentEntries.RefundId(refund), cancellationToken).ConfigureAwait(false))
        {
            return;
        }

        await ReserveAsync(refund, cancellationToken).ConfigureAwait(false);
        try
        {
            await gateway.RefundAsync(refund, cancellationToken).ConfigureAwait(false);
        }
        catch (PaymentDeclinedException)
        {
            await store.ReleaseRefundAsync(refund, cancellationToken).ConfigureAwait(false);
            throw;
        }

        await ledger.PostAsync(PaymentEntries.Refund(refund), cancellationToken).ConfigureAwait(false);
    }

    private async Task ReserveAsync(Refund refund, CancellationToken cancellationToken)
    {
        var isPaid = await ledger.ContainsAsync(PaymentEntries.ChargeId(refund.Payment), cancellationToken).ConfigureAwait(false);
        if (!isPaid || !await store.TryReserveRefundAsync(refund, cancellationToken).ConfigureAwait(false))
        {
            throw new RefundRefusedException($"Refund {refund.Id} of {refund.Payment} is not allowed.");
        }
    }

    private async Task ChargeAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken)
    {
        try
        {
            await gateway.ChargeAsync(reference, amount, cancellationToken).ConfigureAwait(false);
        }
        catch (PaymentDeclinedException)
        {
            await store.ReleaseAsync(reference, cancellationToken).ConfigureAwait(false);
            throw;
        }
        catch (GatewayUnavailableException)
        {
            // The connection may have dropped after the money moved, so ask before giving up.
            if (!await IsChargedAsync(reference, amount, cancellationToken).ConfigureAwait(false))
            {
                throw;
            }
        }
    }

    private async Task<bool> IsChargedAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken)
    {
        var charged = await gateway.FindChargeAsync(reference, cancellationToken).ConfigureAwait(false);
        if (charged is not null && charged != amount)
        {
            throw new PaymentMismatchException($"Payment {reference} was claimed for {amount} but charged {charged}.");
        }

        return charged is not null;
    }
}
