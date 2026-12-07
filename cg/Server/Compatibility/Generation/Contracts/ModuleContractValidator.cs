using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Contracts;

public static class ModuleContractValidator
{
    private static readonly string[] Operations = ["list", "get", "create", "patch", "delete", "lookup", "options"];
    public static void Validate(ModuleContract contract)
    {
        void Fail(string location, string message) => throw new GenerationException("MODULE_CONTRACT", $"{contract.ModuleId}.{location}: {message}");
        if (contract.Operations is null || contract.Models is null || contract.Models.Any(m => m is null) || contract.Lookup is null)
            throw new GenerationException("MODULE_CONTRACT", $"{contract.ModuleId}: operations, models and lookup are required.");
        if (!contract.Operations.Keys.ToHashSet(StringComparer.Ordinal).SetEquals(Operations))
            Fail("operations", "Expected exactly list, get, create, patch, delete, lookup and options operation keys.");
        contract.RepositoryOperations?.ValidateFull();
        var ids = contract.Models.Select(m => m.ModelId).ToHashSet(StringComparer.Ordinal);
        foreach (var (key, operation) in contract.Operations)
        {
            if (operation is null) throw new GenerationException("MODULE_CONTRACT", $"{contract.ModuleId}.operations.{key}: missing operation.");
            foreach (var model in new[] { operation.RequestModel, operation.ResponseModel }.OfType<string>())
                if (!ids.Contains(model)) Fail($"operations.{key}", $"Unknown model {model}.");
            if (!operation.Enabled) continue;
            var expectedRequest = key switch { "create" => contract.ModuleId + ".CreateRequest", "patch" => contract.ModuleId + ".PatchRequest", _ => null };
            var expectedResponse = key is "get" or "create" or "patch" ? contract.ModuleId + ".Entity" : null;
            if (operation.RequestModel != expectedRequest || operation.ResponseModel != expectedResponse)
                Fail($"operations.{key}", "Input/output contract differs from reviewed target.");
            if (key is "list" or "lookup" ? operation.ExecutionMode != "GridId" : operation.ExecutionMode is not null)
                Fail($"operations.{key}.executionMode", "Unsupported execution mode.");
        }
        if (contract.Enabled("lookup") && string.IsNullOrWhiteSpace(contract.Lookup.SourceKey)) Fail("lookup.sourceKey", "SourceKey required.");
    }
}
