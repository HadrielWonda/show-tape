namespace ShowTape.Payments.Exceptions;

/// <summary>The provider refused, and nothing happened there.</summary>
/// <param name="message">What happened.</param>
/// <param name="innerException">The underlying error, if any.</param>
public sealed class PaymentDeclinedException(string message, Exception? innerException = null) : Exception(message, innerException);
