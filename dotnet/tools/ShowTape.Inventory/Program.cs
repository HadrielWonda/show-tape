using System.Reflection;
using ShowTape.Inventory.Output;
using ShowTape.Inventory.Reflection;

// Usage: dotnet run --project dotnet/tools/ShowTape.Inventory -- <output.json>
// Reads the public surface of the referenced Ductape.Sdk package and writes it as JSON.
var outputPath = args.Length == 1
    ? args[0]
    : throw new ArgumentException("Pass exactly one argument: the output JSON path.");

var sdkAssembly = typeof(Ductape.Sdk.Ductape).Assembly;
var version = sdkAssembly.GetCustomAttribute<AssemblyInformationalVersionAttribute>()?.InformationalVersion.Split('+')[0]
    ?? sdkAssembly.GetName().Version?.ToString()
    ?? "unknown";

var methods = new AssemblySurfaceReader(sdkAssembly).Read();
InventoryWriter.Write(new InventoryDocument("dotnet", "Ductape.Sdk", version, methods.ToList()), outputPath);
Console.WriteLine($"Ductape.Sdk {version}: {methods.Count} public methods -> {outputPath}");
