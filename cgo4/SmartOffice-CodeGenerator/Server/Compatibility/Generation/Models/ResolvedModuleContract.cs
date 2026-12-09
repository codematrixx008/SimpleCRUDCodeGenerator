using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Models;

public sealed record ResolvedModuleContract(
    string Revision,
    ReactListTargetContract Registration,
    TargetModuleContract FormSchema,
    FormTsxTargetContract FormTsx,
    TypeScriptModelTargetContract Model,
    ModuleContract Operations,
    ModuleMetadataSnapshot Metadata,
    int[] VisibleFormColumnIds,
    int[] WritableCandidateColumnIds,
    string[] PendingCapabilities);

/// <summary>Phase-one contract preview; not an executable generation or workspace plan.</summary>
public sealed record ModuleContractPreview(string ModuleId, int PageId, int TableId, int GridId,
    int ListTabId, int DetailTabId, string Fingerprint, string[] ArtifactPaths, int[] VisibleFormColumnIds,
    int[] WritableCandidateColumnIds, int PhysicalColumnCount, string[] PendingCapabilities);
