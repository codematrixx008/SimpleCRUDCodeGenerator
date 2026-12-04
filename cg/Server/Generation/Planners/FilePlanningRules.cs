using CodeGenerator.Api.Generation.Contracts;

namespace CodeGenerator.Api.Generation.Planners;

public static class FilePlanningRules
{
    public static bool Enabled(ModuleContract contract, string artifactType) => artifactType switch
    {
        "FormSchema" or "FormTsx" => contract.FormEnabled,
        "ReactList" or "ListHook" => contract.Enabled("list"),
        "ReactDetail" or "DetailHook" => contract.FormEnabled && contract.Enabled("get"),
        "TypeScriptModel" => contract.Models.Length > 0,
        "Api" or "Provider" or "Queries" or "Service" or "Route" => new[] { "get", "create", "patch", "delete" }.Any(contract.Enabled),
        "Lookup" => contract.Enabled("lookup"),
        "Ids" or "Module" => true,
        _ => false
    };
}
