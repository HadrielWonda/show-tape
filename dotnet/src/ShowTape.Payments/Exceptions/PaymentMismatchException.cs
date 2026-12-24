namespace ShowTape.Payments.Exceptions;

/// <summary>The provider holds a charge for this reference with another amount or currency.</summary>
/// <param name="message">What happened.</param>
public sealed class PaymentMismatchException(string message) : Exception(message);
