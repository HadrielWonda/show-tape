using ShowTape.Inventory.Model;

namespace ShowTape.Inventory.Output;

/// <summary>The JSON document the inventory writes. A record because it is pure data.</summary>
/// <param name="Sdk">Always <c>dotnet</c>.</param>
/// <param name="Package">The NuGet package id.</param>
/// <param name="Version">The package version that was read.</param>
/// <param name="Methods">Every public method found.</param>
public sealed record InventoryDocument(string Sdk, string Package, string Version, IReadOnlyList<PublicMethod> Methods);
