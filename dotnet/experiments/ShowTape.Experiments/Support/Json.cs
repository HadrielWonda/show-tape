using System.Text.Encodings.Web;
using System.Text.Json;

namespace ShowTape.Experiments.Support;

/// <summary>Reads the loosely typed dictionaries the SDK returns.</summary>
internal static class Json
{
    private static readonly JsonSerializerOptions Compact = new(JsonSerializerDefaults.Web) { Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping };

    /// <summary>Any SDK result as compact JSON.</summary>
    public static string Of(object? value) => JsonSerializer.Serialize(value, Compact);

    /// <summary>A path of property names or array indexes into a result, or an undefined element.</summary>
    public static JsonElement At(object? value, params string[] path) =>
        path.Aggregate(JsonSerializer.SerializeToElement(value, Compact), Step);

    /// <summary>The text at a path, or an empty string.</summary>
    public static string Text(object? value, params string[] path) =>
        At(value, path) is { ValueKind: not JsonValueKind.Undefined and not JsonValueKind.Null } found ? found.ToString() : string.Empty;

    private static JsonElement Step(JsonElement element, string name)
    {
        if (element.ValueKind == JsonValueKind.Array)
        {
            return int.TryParse(name, out var index) && index < element.GetArrayLength() ? element[index] : default;
        }

        return element.ValueKind == JsonValueKind.Object && element.TryGetProperty(name, out var found) ? found : default;
    }
}
