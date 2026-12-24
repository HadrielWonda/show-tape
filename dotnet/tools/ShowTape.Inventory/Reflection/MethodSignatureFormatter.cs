using System.Reflection;

namespace ShowTape.Inventory.Reflection;

/// <summary>Formats a method as <c>(Type name, Type name) -> ReturnType</c>, generics included.</summary>
public static class MethodSignatureFormatter
{
    /// <summary>Formats the method's parameters and return type.</summary>
    /// <param name="method">The method to format.</param>
    /// <returns>The readable signature.</returns>
    public static string Format(MethodInfo method)
    {
        ArgumentNullException.ThrowIfNull(method);
        var parameters = method.GetParameters().Select(parameter => $"{TypeName(parameter.ParameterType)} {parameter.Name}");
        return $"({string.Join(", ", parameters)}) -> {TypeName(method.ReturnType)}";
    }

    private static string TypeName(Type type)
    {
        if (!type.IsGenericType)
        {
            return type.Name;
        }

        var baseName = type.Name[..type.Name.IndexOf('`', StringComparison.Ordinal)];
        return $"{baseName}<{string.Join(", ", type.GetGenericArguments().Select(TypeName))}>";
    }
}
