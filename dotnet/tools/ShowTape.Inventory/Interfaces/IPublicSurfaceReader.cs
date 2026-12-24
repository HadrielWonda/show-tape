using ShowTape.Inventory.Model;

namespace ShowTape.Inventory.Interfaces;

/// <summary>Reads the public methods an assembly exposes to callers.</summary>
public interface IPublicSurfaceReader
{
    /// <summary>Reads every public method declared on the assembly's exported types.</summary>
    /// <returns>The methods, ordered.</returns>
    PublicSurface Read();
}
