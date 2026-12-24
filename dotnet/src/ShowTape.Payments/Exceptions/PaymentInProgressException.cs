namespace ShowTape.Payments.Exceptions;

/// <summary>Another call already claimed this payment, or claimed it and never finished.</summary>
/// <param name="message">What happened.</param>
public sealed class PaymentInProgressException(string message) : Exception(message);
