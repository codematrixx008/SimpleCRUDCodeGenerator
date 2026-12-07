using CodeGenerator.Api.Generation.Resolvers;
namespace CodeGenerator.Api.Generation.Models;

public sealed record ReactDetailGenerationModel(string ModuleName, string BindingName, string SectionName,
    string RelativePath, int FieldCount, IReadOnlyList<ResolvedImport>? PlannedImports = null, string? AdaptersExport = null, string RecordKey = "id", bool Standard = false, bool HasRowVersion = false);
