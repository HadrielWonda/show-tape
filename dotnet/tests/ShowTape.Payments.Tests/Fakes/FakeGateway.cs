using System.Collections.Concurrent;
using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Interfaces;

namespace ShowTape.Payments.Tests.Fakes;

/// <summary>A provider that, like the real one, charges again every time it is asked.</summary>
internal sealed class FakeGateway : IPaymentGateway
{
    private readonly ConcurrentQueue<(PaymentReference Reference, Money Amount)> _charges = new();
    private int _refunds;

    /// <summary>Thrown before the money moves.</summary>
    public Exception? FailBefore { get; set; }

    /// <summary>Thrown after the money moved.</summary>
    public Exception? FailAfter { get; set; }

    public int Charges => _charges.Count;

    public int Refunds => _refunds;

    public async Task ChargeAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default)
    {
        await Task.Yield();
        Fail(FailBefore);
        _charges.Enqueue((reference, amount));
        Fail(FailAfter);
    }

    public Task<Money?> FindChargeAsync(PaymentReference reference, CancellationToken cancellationToken = default) =>
        Task.FromResult(_charges.Where(charge => charge.Reference == reference).Select(charge => charge.Amount).FirstOrDefault());

    public Task RefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        Fail(FailBefore);
        Interlocked.Increment(ref _refunds);
        Fail(FailAfter);
        return Task.CompletedTask;
    }

    private static void Fail(Exception? error)
    {
        if (error is not null)
        {
            throw error;
        }
    }
}
