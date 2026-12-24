using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Interfaces;

namespace ShowTape.Payments.Tests.Fakes;

/// <summary>Claims in memory; one lock makes every method atomic.</summary>
internal sealed class InMemoryPaymentStore : IPaymentStore
{
    private readonly Lock _gate = new();
    private readonly Dictionary<PaymentReference, (Money Amount, DateTimeOffset TouchedAt)> _claims = [];
    private readonly Dictionary<(PaymentReference, string), long> _refunds = [];

    public Task<bool> TryClaimAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            return Task.FromResult(_claims.TryAdd(reference, (amount, DateTimeOffset.UtcNow)));
        }
    }

    public Task<Money?> TryTakeOverAsync(PaymentReference reference, TimeSpan idleFor, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            if (!_claims.TryGetValue(reference, out var claim) || claim.TouchedAt > DateTimeOffset.UtcNow - idleFor)
            {
                return Task.FromResult<Money?>(null);
            }

            _claims[reference] = (claim.Amount, DateTimeOffset.UtcNow);
            return Task.FromResult<Money?>(claim.Amount);
        }
    }

    public Task ReleaseAsync(PaymentReference reference, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            _claims.Remove(reference);
        }

        return Task.CompletedTask;
    }

    public Task<bool> TryReserveRefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            var refunded = _refunds.Where(pair => pair.Key.Item1 == refund.Payment).Sum(pair => pair.Value);
            var isAllowed = _claims.TryGetValue(refund.Payment, out var claim)
                && claim.Amount.Currency == refund.Amount.Currency
                && refunded + refund.Amount.MinorUnits <= claim.Amount.MinorUnits;
            return Task.FromResult(isAllowed && _refunds.TryAdd((refund.Payment, refund.Id), refund.Amount.MinorUnits));
        }
    }

    public Task ReleaseRefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        lock (_gate)
        {
            _refunds.Remove((refund.Payment, refund.Id));
        }

        return Task.CompletedTask;
    }
}
