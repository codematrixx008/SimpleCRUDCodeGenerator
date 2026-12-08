using CodeGenerator.Api.Generation.Discovery;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Writers;

namespace CodeGenerator.Api.Projects;

public sealed class WorkspaceRegistryService(WorkspaceService workspaces, WorkspaceStore store,
    WorkspaceLockManager locks, TargetProjectScanner scanner, GenerationPlanner planner, WorkspaceManifestStore manifests)
{
    public RegistryScan Scan(string id, CancellationToken ct)
    {
        var workspace = workspaces.Get(id);
        EnsureRegistryContract(workspace);
        return scanner.Scan(workspace, ct);
    }

    private static void EnsureRegistryContract(WorkspaceContext workspace)
    {
        if (WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract))
            throw new WorkspaceException("HRMS_BASE_ONLY", "Legacy artifact registry is not aligned to the HRMS Base.", 409);
    }

    public async Task<WorkspaceContext> ApplyAsync(string id, WorkspaceRegistryRequest request, CancellationToken ct)
    {
        var workspace = workspaces.Get(id, request.ExpectedRevision);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.Get(id, request.ExpectedRevision);
        EnsureRegistryContract(workspace);
        var scan = scanner.Scan(workspace, ct);
        if (scan.Fingerprint != request.ExpectedFingerprint) throw new WorkspaceException("STALE_REGISTRY", "Source changed; scan again.", 409);
        if (request.ArtifactIds is null || request.ArtifactIds.Length == 0 || request.ArtifactIds.Distinct().Count() != request.ArtifactIds.Length)
            throw new WorkspaceException("REGISTRY_SELECTION", "Select unique reviewed exact-content moves.");
        var overrides = workspace.Overrides.Copy();
        var manifest = manifests.Read(workspace);
        foreach (var artifactId in request.ArtifactIds)
        {
            var finding = scan.Findings.SingleOrDefault(f => f.ArtifactId == artifactId);
            if (finding?.CanApply != true) throw new WorkspaceException("REGISTRY_REVIEW", "Only unambiguous exact-content moves are supported.");
            var destination = finding.Candidates.Single();
            if (manifest.Artifacts.TryGetValue(artifactId, out var owned))
            {
                // Relocation updates ownership only; it never moves or rewrites source files.
                if (File.Exists(Path.Combine(workspace.RootPath, owned.RelativePath)) ||
                    WorkspaceTransactionExecutor.CurrentHash(Path.Combine(workspace.RootPath, destination)) != owned.AppliedHash)
                    throw new WorkspaceException("TRACKED_RELOCATION", "Tracked move differs from the last applied source. Review the developer changes first.");
                manifest.Artifacts[artifactId] = owned with { RelativePath = destination };
            }
            overrides.Artifacts[artifactId] = destination;
        }
        _ = planner.Build([], "workspace-registry", overrides);
        var updated = workspace with { Revision = workspace.Revision + 1, Overrides = overrides };
        if (manifest.Artifacts.Count > 0) manifests.Write(workspace, manifest);
        store.Save(updated);
        return updated;
    }
}
