using System.Diagnostics.CodeAnalysis;

namespace ShowTape.Experiments.Harness;

/// <summary>Guards that turn an observation into a verdict.</summary>
internal static class Claim
{
    /// <summary>Fails the running check unless the claim holds.</summary>
    /// <param name="holds">Whether the observed behaviour matches the claim.</param>
    /// <param name="observed">What was observed.</param>
    /// <exception cref="ClaimFailedException">When it does not hold.</exception>
    public static void Holds([DoesNotReturnIf(false)] bool holds, string observed)
    {
        if (!holds)
        {
            throw new ClaimFailedException(observed);
        }
    }

    /// <summary>Requires that an operation is refused, and describes the refusal.</summary>
    /// <param name="operation">The call that must not succeed.</param>
    /// <param name="description">What succeeding would mean.</param>
    /// <returns>The refusal, redacted.</returns>
    /// <exception cref="ClaimFailedException">When the call succeeds.</exception>
    public static async Task<string> RefusedAsync(Func<Task> operation, string description)
    {
        var refusal = await CaptureAsync(operation).ConfigureAwait(false);
        Holds(refusal is not null, $"{description}: not refused");
        return refusal;
    }

    private static async Task<string?> CaptureAsync(Func<Task> operation)
    {
        try
        {
            await operation().ConfigureAwait(false);
            return null;
        }
        catch (Exception error)
        {
            return Redaction.Describe(error);
        }
    }
}
