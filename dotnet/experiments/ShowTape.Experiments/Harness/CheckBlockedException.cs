namespace ShowTape.Experiments.Harness;

/// <summary>Thrown by a check when its precondition is missing, so the claim could not be tested.</summary>
internal sealed class CheckBlockedException(string reason) : Exception(reason);
