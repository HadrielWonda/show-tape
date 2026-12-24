namespace ShowTape.Payments.Ductape;

/// <summary>Which product and environment calls go to.</summary>
/// <param name="Product">The product tag, <c>workspace:product</c>.</param>
/// <param name="Env">The environment slug.</param>
public sealed record DuctapeTarget(string Product, string Env)
{
    /// <summary>Options for one SDK call, starting with the target.</summary>
    internal Dictionary<string, object?> With(params ReadOnlySpan<(string Key, object? Value)> extra)
    {
        var options = new Dictionary<string, object?> { ["product"] = Product, ["env"] = Env };
        foreach (var (key, value) in extra)
        {
            options[key] = value;
        }

        return options;
    }
}
