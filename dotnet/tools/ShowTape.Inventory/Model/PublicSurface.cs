namespace ShowTape.Inventory.Model;

/// <summary>
/// The SDK's public methods, in a stable order so successive inventories diff cleanly.
/// </summary>
public sealed class PublicSurface
{
    private readonly IReadOnlyList<PublicMethod> _methods;

    /// <summary>Creates the collection, ordered by namespace, type and method.</summary>
    /// <param name="methods">The methods found by reflection.</param>
    public PublicSurface(IEnumerable<PublicMethod> methods)
    {
        ArgumentNullException.ThrowIfNull(methods);
        _methods = [.. methods.Distinct().OrderBy(method => method.Namespace, StringComparer.Ordinal)
            .ThenBy(method => method.TypeName, StringComparer.Ordinal)
            .ThenBy(method => method.MethodName, StringComparer.Ordinal)
            .ThenBy(method => method.Signature, StringComparer.Ordinal)];
    }

    /// <summary>How many methods the collection holds.</summary>
    public int Count => _methods.Count;

    /// <summary>The methods, for serialisation.</summary>
    /// <returns>The ordered methods.</returns>
    public IReadOnlyList<PublicMethod> ToList() => _methods;
}
