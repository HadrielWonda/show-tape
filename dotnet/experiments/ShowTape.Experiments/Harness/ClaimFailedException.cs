namespace ShowTape.Experiments.Harness;

/// <summary>Thrown by a check when the behaviour was observed and it contradicts the claim.</summary>
internal sealed class ClaimFailedException(string observed) : Exception(observed);
