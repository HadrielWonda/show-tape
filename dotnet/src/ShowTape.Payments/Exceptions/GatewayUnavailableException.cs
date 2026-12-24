namespace ShowTape.Payments.Exceptions;

/// <summary>The provider did not give a usable answer, so whether it acted is unknown.</summary>
/// <param name="message">What happened.</param>
/// <param name="innerException">The underlying error, if any.</param>
public sealed class GatewayUnavailableException(string message, Exception? innerException = null) : Exception(message, innerException);
