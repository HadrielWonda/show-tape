namespace ShowTape.Payments.Exceptions;

/// <summary>The refund was not allowed: unknown payment, repeated refund id, or more than was paid.</summary>
/// <param name="message">What happened.</param>
public sealed class RefundRefusedException(string message) : Exception(message);
