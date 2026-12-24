using System.Reflection;
using ShowTape.Inventory.Interfaces;
using ShowTape.Inventory.Model;

namespace ShowTape.Inventory.Reflection;

/// <summary>
/// Reads an assembly's public surface by reflection: every public, non-inherited method on
/// every exported type, property accessors and compiler-generated members excluded. Reflection
/// is used instead of the XML documentation file because that file omits undocumented members.
/// </summary>
/// <param name="assembly">The assembly to read.</param>
public sealed class AssemblySurfaceReader(Assembly assembly) : IPublicSurfaceReader
{
    private const BindingFlags DeclaredPublicMembers =
        BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly;

    /// <inheritdoc />
    public PublicSurface Read() =>
        new(assembly.GetExportedTypes().SelectMany(MethodsOf));

    private static IEnumerable<PublicMethod> MethodsOf(Type type) =>
        type.GetMethods(DeclaredPublicMembers)
            .Where(method => !method.IsSpecialName)
            .Select(method => new PublicMethod(
                type.Namespace ?? string.Empty,
                type.Name,
                method.Name,
                MethodSignatureFormatter.Format(method)));
}
