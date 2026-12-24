using ShowTape.Ledger.Amounts;

namespace ShowTape.Payments;

/// <summary>A request to give back all or part of a payment.</summary>
/// <param name="Id">Our id for this refund; the same id is never refunded twice.</param>
/// <param name="Payment">The payment to refund.</param>
/// <param name="Amount">How much to give back.</param>
public sealed record Refund(string Id, PaymentReference Payment, Money Amount);
