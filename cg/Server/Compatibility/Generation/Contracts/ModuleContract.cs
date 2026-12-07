namespace CodeGenerator.Api.Generation.Contracts;

// API operation semantics are distinct from SQL column/UI metadata. Field contracts remain in the existing reviewed TypeScript model targets.
public sealed record ModelContract(string ModelId, string Role);
public sealed record OperationContract(bool Enabled, string? ExecutionMode = null,
    string? RequestModel = null, string? ResponseModel = null);
public sealed record LookupContract(string LookupId, string SourceKey, string SymbolId);
public sealed record ModuleContract(string ModuleId, int TableId,
    Dictionary<string, OperationContract> Operations, bool FormEnabled, ModelContract[] Models, LookupContract Lookup,
    RepositoryOperationProfile? RepositoryOperations = null)
{
    public bool Enabled(string operation) => Operations.TryGetValue(operation, out var value) && value.Enabled;
}
