namespace ShowTape.Inventory.Model;

/// <summary>
/// One public method of the SDK, as reflection sees it. A record, because it is serialised
/// as-is into the inventory JSON; it carries data and no behaviour.
/// </summary>
/// <param name="Namespace">The declaring type's namespace, such as <c>Ductape.Sdk.Features</c>.</param>
/// <param name="TypeName">The declaring type's name, such as <c>FeatureService</c>.</param>
/// <param name="MethodName">The method name.</param>
/// <param name="Signature">Parameter list and return type, for human reading.</param>
public sealed record PublicMethod(string Namespace, string TypeName, string MethodName, string Signature);
