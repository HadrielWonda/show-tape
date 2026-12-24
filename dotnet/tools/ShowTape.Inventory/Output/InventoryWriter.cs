using System.Text.Json;

namespace ShowTape.Inventory.Output;

/// <summary>Writes an inventory document as indented camelCase JSON with a trailing newline.</summary>
public static class InventoryWriter
{
    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        WriteIndented = true,
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
    };

    /// <summary>Serialises the document to the given path, creating its folder if needed.</summary>
    /// <param name="document">The inventory to write.</param>
    /// <param name="path">Destination file path.</param>
    public static void Write(InventoryDocument document, string path)
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(path))!);
        File.WriteAllText(path, JsonSerializer.Serialize(document, SerializerOptions) + "\n");
    }
}
