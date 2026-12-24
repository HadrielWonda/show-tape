namespace ShowTape.Experiments.Harness;

/// <summary>
/// The recorded outcome of one experiment on one SDK version. <c>Withheld</c> counts failed security
/// checks left out of a public report.
/// </summary>
internal sealed record ExperimentReport(
    string Id,
    string Title,
    string Sdk,
    string SdkVersion,
    string RanAt,
    IReadOnlyList<CheckResult> Checks,
    int? Withheld = null);
