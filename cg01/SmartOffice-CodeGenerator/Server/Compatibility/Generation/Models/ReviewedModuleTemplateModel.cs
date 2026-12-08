using CodeGenerator.Api.Generation.Contracts;

namespace CodeGenerator.Api.Generation.Models;

/// <summary>Explicit substitutions for reviewed target contracts, never arbitrary object import.</summary>
public sealed record ReviewedModuleTemplateModel(string ModuleName, string Namespace,
    IReadOnlyDictionary<string, string> Imports, IReadOnlyDictionary<string, string> Limits,
    string ServerModuleNamespace, ReactListTargetContract Registration, TypeScriptModelTargetContract Model, SimpleMasterDataPhysicalContract? SimplePhysical = null, string? AdaptersExport = null,
    RepositoryOperationProfile? RepositoryOperations = null, string? ToolbarDefaultsImport = null,
    FormTsxGenerationModel? StandardForm = null, ResolvedModuleContract? StandardBackend = null);

/// <summary>Formatting and optional client export are explicit reviewed capabilities, not module-name tests.</summary>
public sealed record ModuleTemplateStyle(int SearchColumnId, bool CompactIds = false,
    bool ExportOptionsLoader = false, bool ExpandedFormatting = false, bool DetailedContractDocs = false, bool SimpleMasterData = false);

public sealed record SimpleMasterDataPhysicalContract(string TableName, IReadOnlyList<string> Definitions);
