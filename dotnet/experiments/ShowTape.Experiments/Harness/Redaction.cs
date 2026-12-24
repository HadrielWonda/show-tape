using System.Text.RegularExpressions;

namespace ShowTape.Experiments.Harness;

/// <summary>Removes credentials from text before it is printed or written to a report.</summary>
internal static partial class Redaction
{
    private const int LongestDescription = 400;

    /// <summary>Describes an error on one line, redacted.</summary>
    public static string Describe(Exception error)
    {
        var text = Clean($"{error.GetType().Name}: {Whitespace().Replace(error.Message, " ")}");
        return text[..Math.Min(text.Length, LongestDescription)];
    }

    /// <summary>Replaces URLs with credentials, ciphertext, JWTs and long tokens by markers.</summary>
    public static string Clean(string text)
    {
        var withoutUrls = CredentialUrl().Replace(text, "$1://[redacted]");
        var withoutCiphertext = Ciphertext().Replace(withoutUrls, "[ciphertext]");
        return LongToken().Replace(JsonWebToken().Replace(withoutCiphertext, "[jwt]"), "[token]");
    }

    [GeneratedRegex(@"\s+")]
    private static partial Regex Whitespace();

    [GeneratedRegex(@"\b([a-z][a-z0-9+.-]*)://[^\s""'/@]+@[^\s""']+", RegexOptions.IgnoreCase)]
    private static partial Regex CredentialUrl();

    [GeneratedRegex(@"\b[0-9a-f]{32}:[A-Za-z0-9+/=]{16,}")]
    private static partial Regex Ciphertext();

    [GeneratedRegex(@"\beyJ[\w-]+\.[\w-]+(?:\.[\w-]+)?")]
    private static partial Regex JsonWebToken();

    [GeneratedRegex(@"\b[\w-]{60,}\b")]
    private static partial Regex LongToken();
}
