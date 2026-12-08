using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Models.Generation;

public enum GenerationScope { SelectedArtifacts, SkeletonOnly, SkeletonAndModules }

public sealed record ModuleGenerationSelection(string ModuleId, int PageId, string ExpectedRevision);
public sealed record ProjectGenerationRequest(ModuleGenerationSelection[] Modules, string[] ArtifactTypes,
    string? ExpectedPlanFingerprint = null, string OutputMode = "GeneratedFilesOnly", bool IncludeRelocationDependencies = true, string Scope = "SelectedArtifacts", string? ProjectName = null, string[]? InstalledModuleIds = null)
{
    // A reviewed independent design, exclusive of ordinary module selection.
    public DesignGenerationRequest? Design { get; init; }

    // Server-only validated target; the browser cannot provide a path/context.
    [System.Text.Json.Serialization.JsonIgnore]
    public CodeGenerator.Api.Projects.WorkspaceContext? Workspace { get; init; }

    // Derived from the validated workspace manifest, never from a client request.
    [System.Text.Json.Serialization.JsonIgnore]
    public string[]? InstalledArtifactIds { get; init; }

    [System.Text.Json.Serialization.JsonIgnore]
    public string? WorkspaceContract { get; init; }

    [System.Text.Json.Serialization.JsonIgnore]
    public GenerationScope ParsedScope => Enum.TryParse<GenerationScope>(Scope, false, out var value) && Enum.IsDefined(value)
        ? value : throw new CodeGenerator.Api.Generation.Models.GenerationException("GENERATION_SCOPE", "Choose a reviewed generation scope.");
}
public sealed record ProjectGenerationResult(ProjectPlan Plan, IReadOnlyList<RenderedArtifact> Artifacts);
