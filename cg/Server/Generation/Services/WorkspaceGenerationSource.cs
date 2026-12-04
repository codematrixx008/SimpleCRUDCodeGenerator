using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Generation.Services;

public interface IWorkspaceGenerationSource
{
    Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct);
}

public sealed class WorkspaceGenerationSource(ProjectGenerationService projects, IConfiguration configuration,
    ProjectSkeletonProvider skeleton, DesignComponentGenerationService designs,
    WorkspaceSourceReader sources, WorkspaceManifestStore manifests, GeneratedSnapshotStore snapshots) : IWorkspaceGenerationSource
{
    public async Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct)
    {
        var scope = request.ParsedScope;
        if (WorkspaceTargetContract.IsHrmsBase(request.WorkspaceContract))
        {
            if (request.Workspace is { Mode: "Existing" } workspace && scope == GenerationScope.SelectedArtifacts)
            {
                return await RenderStandardModuleAsync(request, overrides, ct);
            }
            if (scope != GenerationScope.SkeletonOnly || request.Design is not null || request.Modules is null || request.Modules.Length != 0 ||
                request.ArtifactTypes is null || request.ArtifactTypes.Length != 0)
                throw new WorkspaceException("HRMS_BASE_ONLY", "Latest HRMS supports Base source copy only; module generation is not yet aligned.", 409);
            if (WorkspaceTargetContract.IsBaseProject(request.WorkspaceContract)) return skeleton.PlanBaseProject(request.ProjectName ?? "SmartOffice", ct);
            return WorkspaceTargetContract.IsAc01(request.WorkspaceContract)
                ? skeleton.PlanAc01(request.ProjectName ?? "SmartOffice", ct)
                : skeleton.PlanHrms(request.ProjectName ?? "SmartOffice", ct);
        }
        if (request.Design is { } design)
        {
            if (scope != GenerationScope.SelectedArtifacts || request.OutputMode != "GeneratedFilesOnly" ||
                request.Modules is null || request.Modules.Length != 0 || request.ArtifactTypes is null || request.ArtifactTypes.Length != 2 ||
                !request.ArtifactTypes.ToHashSet(StringComparer.Ordinal).SetEquals(new[] { "FormSchema", "FormTsx" }))
                throw new GenerationException("DESIGN_SELECTION", "Select the complete reviewed component pair without business module or skeleton output.");
            if (string.IsNullOrWhiteSpace(configuration.GetConnectionString("DefaultConnection")))
                throw new WorkspaceException("METADATA_CONNECTION", "Configure DefaultConnection to generate from committed SQL metadata.");
            if (overrides.Modules.ContainsKey("addresses") || overrides.Modules.ContainsKey("address-add-edit") || overrides.Modules.ContainsKey("phoneNumbers") || overrides.Modules.ContainsKey("phone-add-edit") ||
                overrides.Artifacts.Keys.Any(key => key.StartsWith("design.address-add-edit.", StringComparison.Ordinal) || key.StartsWith("design.phone-add-edit.", StringComparison.Ordinal)))
                throw new GenerationException("DESIGN_RELOCATION", "The reviewed popup requires the original target paths.");
            if (design.RelatedSection && (overrides.Modules.Count != 0 || overrides.Artifacts.Count != 0))
                throw new GenerationException("DESIGN_RELOCATION", "Related section generation requires reviewed original paths.");
            return await designs.WorkspaceAsync(design, request.ExpectedPlanFingerprint, ct);
        }
        if (scope == GenerationScope.SkeletonOnly)
        {
            if (request.Modules.Length != 0 || request.ArtifactTypes.Length != 0)
                throw new GenerationException("SKELETON_SELECTION", "Skeleton-only generation takes no business module selection.");
            return skeleton.Plan(request.ProjectName ?? "SmartOffice", ct);
        }
        if (scope == GenerationScope.SkeletonAndModules &&
            (request.Modules is null || request.Modules.Length == 0 || request.ArtifactTypes is null ||
             !request.ArtifactTypes.Contains("ReactModule", StringComparer.Ordinal) ||
             !request.ArtifactTypes.Contains("CSharpModule", StringComparer.Ordinal)))
            throw new GenerationException("BOOTSTRAP_MODULE_SELECTION", "Select at least one reviewed module and both complete React and C# module layers for combined initialization.");
        if (string.IsNullOrWhiteSpace(configuration.GetConnectionString("DefaultConnection")))
            throw new WorkspaceException("METADATA_CONNECTION", "Configure DefaultConnection to generate from committed SQL metadata.");
        var expected = request.ExpectedPlanFingerprint;
        var preparedSkeleton = scope == GenerationScope.SkeletonAndModules
            ? skeleton.Plan(request.ProjectName ?? "SmartOffice", ct) : null;
        var modules = await projects.ExecuteAsync(scope == GenerationScope.SkeletonAndModules
            ? request with { ExpectedPlanFingerprint = null, Scope = "SelectedArtifacts" } : request, true, ct, overrides, preparedSkeleton);
        if (scope == GenerationScope.SelectedArtifacts) return modules;
        var result = Combine(preparedSkeleton!, modules);
        DependencyGraph.ValidateCuratedFiles(result.Plan, result.Artifacts.Select(a => a.RelativePath));
        if (request.ArtifactTypes.Contains(SqlGenerationService.Selection, StringComparer.Ordinal))
            result = result with { Plan = result.Plan with { Diagnostics = result.Plan.Diagnostics
                .Where(d => d.Code != "DATABASE_SETUP_REQUIRED")
                .Append(new GenerationDiagnostic("SQL_OPERATOR_SETUP", "warning", "SQL files only: review and run the generated fresh setup manually against a new test database.")).ToArray() } };
        if (expected is not null && result.Plan.Fingerprint != expected)
            throw new GenerationException("STALE_PLAN", "Skeleton or committed module inputs changed. Rebuild the plan.");
        return result;
    }

    internal async Task<ProjectGenerationResult> RenderStandardModuleAsync(ProjectGenerationRequest request,
        PathOverrides overrides, CancellationToken ct, ModuleMetadataSnapshot? committedFixture = null)
    {
        var workspace = request.Workspace ?? throw new WorkspaceException("WORKSPACE_CONTEXT", "A validated workspace is required.");
        if (workspace.Mode != "Existing" || !WorkspaceTargetContract.IsAc01(workspace.TargetContract))
            throw new WorkspaceException("STANDARD_WORKSPACE_TARGET", "Select an Existing AC01 target. Historical targets need a separately verified baseline transition.");
        if (overrides.Modules.Count != 0 || overrides.Artifacts.Any(pair =>
            !manifests.Read(workspace).Artifacts.TryGetValue(pair.Key, out var owned) || owned.RelativePath != pair.Value))
            throw new WorkspaceException("STANDARD_RELOCATION_REVIEW", "Standard module relocation requires ownership review; no files were changed.");
        var (rendered, contract) = await projects.RenderStandardWorkspaceAsync(request, ct, committedFixture);
        if (request.ArtifactTypes.Contains("SqlModule", StringComparer.Ordinal))
            rendered = await SqlProjectIntegration.ComposeAsync(rendered, contract, workspace, sources, manifests.Read(workspace), skeleton.TrustedAc01ContentRoot, ct);
        var integrated = StandardModuleWorkspaceIntegration.Compose(rendered, contract, workspace, sources, manifests.Read(workspace), snapshots, skeleton.TrustedAc01ContentRoot);
        if (request.ExpectedPlanFingerprint is not null && request.ExpectedPlanFingerprint != integrated.Plan.Fingerprint)
            throw new GenerationException("STALE_PLAN", "Committed metadata, templates or target composition changed. Compare again.");
        return integrated;
    }

    public static ProjectGenerationResult Combine(ProjectGenerationResult skeleton, ProjectGenerationResult modules)
    {
        // A business relocation must never replace shared infrastructure. Only the
        // two reviewed composition companions are intentionally replaced.
        var skeletonByPath = skeleton.Plan.Artifacts.ToDictionary(a => a.Artifact.RelativePath, StringComparer.OrdinalIgnoreCase);
        var skeletonById = skeleton.Plan.Artifacts.ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        foreach (var item in modules.Plan.Artifacts.Where(a => a.Action == "Generate"))
        {
            var descriptor = item.Artifact;
            var overlaps = skeletonByPath.TryGetValue(descriptor.RelativePath, out var shared);
            if (!overlaps && !skeletonById.ContainsKey(descriptor.ArtifactId)) continue;
            if (shared is null || shared.Artifact.ArtifactId != descriptor.ArtifactId ||
                shared.Artifact.RelativePath != descriptor.RelativePath ||
                descriptor.ArtifactId is not ("shared.ReactRegistration" or "shared.CSharpRegistration"))
                throw new GenerationException("SKELETON_COLLISION", "Module output would replace reviewed infrastructure: " + descriptor.RelativePath);
        }
        var artifacts = skeleton.Plan.Artifacts.Concat(modules.Plan.Artifacts).GroupBy(a => a.Artifact.ArtifactId)
            .Select(group => group.LastOrDefault(a => a.Action == "Generate") ?? group.Last()).ToArray();
        var aliases = new Dictionary<string, string>(StringComparer.Ordinal);
        artifacts = artifacts.GroupBy(a => a.Artifact.RelativePath, StringComparer.Ordinal).Select(group =>
        {
            var selected = group.LastOrDefault(a => a.Action == "Generate") ?? group.Last();
            foreach (var alias in group) aliases[alias.Artifact.ArtifactId] = selected.Artifact.ArtifactId;
            return selected;
        }).ToArray();
        var registry = new ArtifactRegistry();
        foreach (var artifact in artifacts) registry.Add(artifact.Artifact);
        var output = skeleton.Artifacts.Concat(modules.Artifacts).GroupBy(a => a.RelativePath, StringComparer.Ordinal)
            .Select(group => group.Last()).OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
        var plan = modules.Plan with
        {
            Fingerprint = GenerationPlanner.Fingerprint(new { Skeleton = skeleton.Plan.Fingerprint, Modules = modules.Plan.Fingerprint }),
            Artifacts = artifacts,
            Symbols = modules.Plan.Symbols.Select(symbol => symbol.ArtifactId is { } id && aliases.TryGetValue(id, out var canonical)
                ? symbol with { ArtifactId = canonical } : symbol).ToArray(),
            Diagnostics = skeleton.Plan.Diagnostics.Concat(modules.Plan.Diagnostics).ToArray()
        };
        return new(plan, output);
    }
}
