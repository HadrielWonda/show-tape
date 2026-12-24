namespace ShowTape.Experiments.Support;

/// <summary>Values from the git-ignored <c>.env.local</c>; variables already set in the shell win.</summary>
internal sealed class LocalSettings
{
    private const string FileName = ".env.local";

    private readonly Dictionary<string, string> _values;

    private LocalSettings(string repository, Dictionary<string, string> values)
    {
        Repository = repository;
        _values = values;
    }

    /// <summary>The repository root: the folder that holds <c>.env.local</c>.</summary>
    public string Repository { get; }

    /// <summary>Finds <c>.env.local</c> upwards from the working folder and reads it.</summary>
    /// <exception cref="FileNotFoundException">When no parent folder has one.</exception>
    public static LocalSettings Load()
    {
        var folder = new DirectoryInfo(Directory.GetCurrentDirectory());
        while (folder is not null && !File.Exists(Path.Combine(folder.FullName, FileName)))
        {
            folder = folder.Parent;
        }

        var repository = folder?.FullName ?? throw new FileNotFoundException($"{FileName} not found (see .env.example).");
        return new LocalSettings(repository, Parse(File.ReadAllLines(Path.Combine(repository, FileName))));
    }

    /// <summary>Reads one required value.</summary>
    /// <exception cref="InvalidOperationException">Naming the variable, when it is missing.</exception>
    public string Require(string name) =>
        Environment.GetEnvironmentVariable(name) ?? _values.GetValueOrDefault(name) ?? throw new InvalidOperationException($"Set {name} in {FileName}.");

    private static Dictionary<string, string> Parse(IEnumerable<string> lines) =>
        lines
            .Where(line => line.Contains('=', StringComparison.Ordinal) && !line.TrimStart().StartsWith('#'))
            .Select(line => line.Split('=', 2))
            .GroupBy(parts => parts[0].Trim())
            .ToDictionary(group => group.Key, group => group.Last()[1].Trim().Trim('"', '\''));
}
