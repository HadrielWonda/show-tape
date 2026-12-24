namespace ShowTape.Experiments.Harness;

/// <summary>One measured claim, in the format the TypeScript harness writes too.</summary>
/// <param name="Name">The claim, in words.</param>
/// <param name="Operations">Matrix operations the check called, as <c>capability.operation</c>.</param>
/// <param name="Verdict"><c>pass</c>, <c>fail</c> or <c>blocked</c>.</param>
/// <param name="Evidence">What was observed.</param>
/// <param name="Milliseconds">How long the check took.</param>
internal sealed record CheckResult(
    string Name,
    IReadOnlyList<string> Operations,
    string Verdict,
    string Evidence,
    long Milliseconds);
