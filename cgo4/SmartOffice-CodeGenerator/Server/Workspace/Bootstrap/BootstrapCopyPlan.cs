using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

/// <summary>Latest AR03 only. No token rendering, target comparison or database access.</summary>
internal sealed class BootstrapCopyPlan
{
    internal sealed record FileEntry(string RelativePath, string Sha256, byte[] Bytes);
    internal WorkspaceContext Workspace { get; }
    internal string PlanFingerprint { get; }
    internal IReadOnlyList<FileEntry> Files { get; }
    internal int SourceFileCount { get; }
    internal long SourceBytes { get; }

    private BootstrapCopyPlan(WorkspaceContext workspace, string fingerprint, List<FileEntry> files, int count, long bytes)
    {
        Workspace = workspace;
        PlanFingerprint = fingerprint;
        Files = files.AsReadOnly();
        SourceFileCount = count;
        SourceBytes = bytes;
    }

    // Bind operation-specific portable intent only after reviewed approval. Keep the
    // original source inventory and fingerprints unchanged for preview compatibility.
    internal BootstrapCopyPlan WithFirstFile(string relativePath, byte[] bytes) => new(Workspace, PlanFingerprint,
        [new FileEntry(relativePath, WorkspaceSourceReader.Hash(bytes), bytes), .. Files], SourceFileCount, SourceBytes);

    internal static BootstrapCopyPlan Prepare(WorkspaceContext workspace, string sourceRoot, WorkspaceCapacityLimits limits, CancellationToken ct)
    {
        if (workspace.Mode != "New" || workspace.TargetContract != WorkspaceTargetContract.BaseProject ||
            workspace.MetadataScope != "DefaultConnection" || string.IsNullOrWhiteSpace(workspace.Name) || workspace.Name.Length > 100)
            throw new WorkspaceException("BOOTSTRAP_CONTRACT", "Dedicated copy supports only a registered New AR03 workspace.", 409);
        if (WorkspacePathValidator.Overlaps(workspace.RootPath, sourceRoot))
            throw new WorkspaceException("BOOTSTRAP_SOURCE_PROTECTED", "Bootstrap source overlaps the destination.", 403);
        var snapshot = BaseProjectProvider.ReadVerifiedSnapshot(sourceRoot, limits, ct);
        // Preserve existing skeleton fingerprint and BaseCopy artifact identity.
        var fingerprint = GenerationPlanner.Fingerprint(new { Name = workspace.ProjectName ?? workspace.Name, BaseProjectProvider.ManifestHash });
        var artifacts = new Dictionary<string, ManifestArtifact>(StringComparer.Ordinal);
        var files = new List<FileEntry>(snapshot.Length + 2);
        foreach (var source in snapshot)
        {
            ct.ThrowIfCancellationRequested();
            var entry = source.Entry;
            var id = "skeleton." + GenerationPlanner.Fingerprint(entry.RelativePath);
            artifacts.Add(id, new(id, entry.RelativePath, entry.Sha256, entry.Sha256, "BaseCopy", fingerprint));
            files.Add(new(entry.RelativePath, entry.Sha256, source.Bytes));
        }
        var manifest = new WorkspaceManifest(2, workspace.WorkspaceId, workspace.TargetContract, artifacts,
            ProjectId: workspace.EffectiveProjectId);
        AddState(".codegen/project.json", WorkspacePortableState.ProjectBytes(workspace));
        AddState(".codegen/manifest.json", WorkspacePortableState.ManifestBytes(manifest));
        // Two bounded portable operation records are created only after approval.
        limits.Validate(files.Count + 2, files.Sum(file => (long)file.Bytes.Length) + 2 * BootstrapPortableReceipt.MaximumRecordBytes);
        return new(workspace, fingerprint, files, snapshot.Length, snapshot.Sum(file => (long)file.Bytes.Length));

        void AddState(string path, byte[] bytes) => files.Add(new(path, WorkspaceSourceReader.Hash(bytes), bytes));
    }
}
