using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using System.Text.Json;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Adapter to the existing approval cache and transaction services, not a second generator.
public sealed class FreshWorkspaceLifecycle(WorkspaceGenerationPreview generator, GenerationMetadataReader metadata,
    WorkspaceSourceReader sources, WorkspaceManifestStore manifests, GeneratedSnapshotStore snapshots,
    ThreeWayComparisonService comparison, WorkspacePreviewCache cache, WorkspaceSourceValidator validator,
    WorkspaceService workspaces, LocalWorkspaceSetupService setup, WorkspacePathValidator pathsPolicy, IConfiguration configuration, IHostEnvironment environment,
    WorkspaceCapacityLimits? limits = null)
{
    private static string Fingerprint(object value) => WorkspaceSourceReader.Hash(JsonSerializer.SerializeToUtf8Bytes(value));

    public bool TestApplyEnabled(WorkspaceContext workspace)
    {
        if (!FreshWorkspacePolicy.ApplyEnabled(workspace, configuration, environment)) return false;
        var active = setup.Status().ActiveWorkspace;
        return active?.WorkspaceId == workspace.WorkspaceId && active.Revision == workspace.Revision;
    }

    private void RequireActive(WorkspaceContext workspace)
    {
        var active = setup.Status().ActiveWorkspace;
        if (active is null || active.WorkspaceId != workspace.WorkspaceId || active.Revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Selected workspace changed; regenerate.", 409);
    }

    public async Task<WorkspaceModelPreviewResult> PreviewAsync(WorkspaceContext workspace, int pageId, CancellationToken ct)
    {
        RequireActive(workspace);
        workspaces.ValidateBootstrap(workspace);
        var manifestHash = manifests.Fingerprint(workspace);
        var projectHash = CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor.CurrentHash(pathsPolicy.State(workspace, ".codegen/project.json"));
        var manifest = manifests.Read(workspace);
        var raw = await generator.GenerateWorkspacePreviewAsync(metadata, pageId, workspace, sources, ct, advisoryComparison: true);
        var diagnostics = new List<GenerationDiagnostic>();
        foreach (var note in raw.ReviewNotes.Where(n => n.StartsWith("D", StringComparison.Ordinal) || n.StartsWith("AR02 B05:", StringComparison.Ordinal)))
            diagnostics.Add(new("METADATA_REVIEW", "error", note));
        foreach (var decision in raw.Registrations ?? [])
        {
            if (!FreshWorkspacePolicy.IsSql(decision.RelativePath) && (decision.Status is "Blocked" or "Conflict" ||
                decision.Status == "Review" && (decision.RelativePath.EndsWith("common.json", StringComparison.Ordinal) || decision.RelativePath == SharedRegistrationComposer.Sidebar)))
                diagnostics.Add(new("REGISTRATION_REVIEW", "error", decision.RelativePath + ": " + decision.Message));
        }
        var changes = new List<WorkspaceChange>();
        var display = new List<ModelPreviewChange>();
        var generated = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        var proposed = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        var ownersByPath = manifest.Artifacts.Values.ToDictionary(artifact => artifact.RelativePath, StringComparer.OrdinalIgnoreCase);
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var ids = new HashSet<string>(StringComparer.Ordinal);
        var rename = FreshSectionRename.Resolve(workspace, sources, manifest, pageId, raw.Files, ct);
        foreach (var prior in rename.Retired)
        {
            var current = sources.Read(workspace, prior.RelativePath);
            var key = Fingerprint(new { prior.ArtifactId, prior.RelativePath, Operation = "Retire" });
            var empty = Array.Empty<byte>();
            var hash = WorkspaceSourceReader.Hash(empty);
            generated.Add(key, empty); proposed.Add(key, empty);
            changes.Add(new(key, prior.ArtifactId, prior.RelativePath, "Retire", current.Hash, hash, current.Text, "", null, current.Text, Operation: "Retire"));
            display.Add(new("SG01", prior.RelativePath, "Retire", current.Text, "", current.Hash, hash, key, Ownership: prior.Ownership));
        }
        foreach (var file in rename.Files)
        {
            ct.ThrowIfCancellationRequested();
            if (!FreshWorkspacePolicy.AllowsSource(file.RelativePath) || !paths.Add(file.RelativePath))
                throw new WorkspaceException("FRESH_PATH", "Output outside fresh source policy or duplicate path.");
            var id = FreshWorkspacePolicy.ArtifactId(pageId, file.TemplateId, file.RelativePath, file.OwnerDesignPageId);
            if (!ids.Add(id)) throw new WorkspaceException("FRESH_ID", "Duplicate fresh artifact identity.");
            var owner = ownersByPath.GetValueOrDefault(file.RelativePath);
            if (owner is not null && (owner.RelativePath != file.RelativePath || owner.Ownership != "BaseCopy" && owner.ArtifactId != id) ||
                manifest.Artifacts.TryGetValue(id, out var other) && other.RelativePath != file.RelativePath && !rename.Retired.Any(r => r.ArtifactId == id && r.RelativePath == other.RelativePath))
                throw new WorkspaceException("ARTIFACT_OWNERSHIP", "Another artifact owns this path or relocation needs review: " + file.RelativePath);
            var current = sources.Read(workspace, file.RelativePath);
            var bytes = WorkspaceSourceReader.Encode(file.GeneratedContent, current);
            if (current.Hash != file.OriginalHash || WorkspaceSourceReader.Hash(bytes) != file.GeneratedHash)
            {
                sources.InvalidatePreviewIndex();
                throw new WorkspaceException("STALE_SOURCE", "Source changed during approval construction.", 409);
            }
            var ancestor = owner?.Ownership == "Generated" ? WorkspaceSourceReader.Decode(snapshots.Read(workspace, owner.GeneratedHash)).Text : null;
            var shared = FreshWorkspacePolicy.IsShared(file.RelativePath);
            var exact = shared || FreshWorkspacePolicy.IsSql(file.RelativePath);
            var status = current.Hash == file.GeneratedHash ? new ThreeWayResult("Unchanged") :
                shared ? new ThreeWayResult("Untracked") : exact ? new ThreeWayResult(owner?.Ownership != "Generated" ? current.Exists ? "Untracked" : "Create" :
                    !current.Exists ? "DeletedExternally" : current.Hash == owner.GeneratedHash ? "Update" : file.GeneratedHash == owner.GeneratedHash ? "PreserveDeveloperChange" : "Conflict") :
                comparison.Compare(ancestor, current.Text, file.GeneratedContent);
            var key = Fingerprint(new { id, file.RelativePath });
            generated.Add(key, bytes);
            proposed.Add(key, status.MergedText is null ? bytes : WorkspaceSourceReader.Encode(status.MergedText, current));
            if (bytes.Length > WorkspaceSourceReader.MaximumFileBytes || proposed[key].Length > WorkspaceSourceReader.MaximumFileBytes)
                throw new WorkspaceException("SOURCE_SIZE", "Approval source exceeds capacity.");
            changes.Add(new(key, id, file.RelativePath, status.Status, current.Hash, file.GeneratedHash, current.Text, file.GeneratedContent, status.MergedText, ancestor));
            display.Add(file with { ChangeId = key, Status = status.Status switch { "Create" => "New", "Update" => "Modified", _ => status.Status }, MergedContent = status.MergedText, BaselineContent = ancestor, Ownership = owner?.Ownership ?? "Untracked" });
        }
        var coherent = changes.Where(c => !FreshWorkspacePolicy.IsSql(c.RelativePath) && c.Status is not ("Unchanged" or "PreserveDeveloperChange")).Select(c => c.ChangeId).ToArray();
        changes = changes.Select(c => c with { RequiredChangeIds = FreshWorkspacePolicy.IsSql(c.RelativePath) ? [] : coherent.Where(id => id != c.ChangeId).ToArray() }).ToList();
        (limits ?? new()).Validate(changes.Count, generated.Values.Sum(b => (long)b.Length), artifacts: true);
        (limits ?? new()).Validate(changes.Count, proposed.Values.Sum(b => (long)b.Length), artifacts: true);
        try { await validator.ValidateBatchAsync(changes.Where(c => c.Status != "Unchanged" && c.Operation != "Retire").Select(c => (c.RelativePath, WorkspaceSourceReader.Decode(proposed[c.ChangeId]).Text!)), ct); }
        catch (WorkspaceException ex) { diagnostics.Add(new(ex.Code, "error", ex.Message)); }
        if (manifests.Fingerprint(workspace) != manifestHash || CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor.CurrentHash(pathsPolicy.State(workspace, ".codegen/project.json")) != projectHash) throw new WorkspaceException("STALE_MANIFEST", "Ownership changed; regenerate.", 409);
        RequireActive(workspace);
        var plan = raw.HostFingerprint ?? throw new WorkspaceException("FRESH_FINGERPRINT", "Missing fresh plan fingerprint.");
        var view = new WorkspaceChangeSet(Guid.NewGuid().ToString("N"), workspace.WorkspaceId, workspace.Revision,
            Fingerprint(new { plan, manifestHash, projectHash, changes }), plan, DateTimeOffset.UtcNow.AddMinutes(20), changes, diagnostics);
        // Request is an envelope for the existing cache only; fresh revalidation never dispatches it to the legacy renderer.
        cache.AddFresh(new(new(workspace.WorkspaceId, workspace.Revision, new ProjectGenerationRequest([], [])), workspace, view, manifestHash,
            new Dictionary<string, string?> { [".codegen/project.json"] = projectHash }, generated, proposed, FreshPageId: pageId));
        return raw with { Files = display.ToArray(), Approval = view, CanApply = TestApplyEnabled(workspace) && !diagnostics.Any(d => d.Severity == "error") };
    }

    public async Task RevalidateAsync(RetainedWorkspacePreview preview, CancellationToken ct)
    {
        var workspace = workspaces.Get(preview.Workspace.WorkspaceId, preview.Workspace.Revision);
        RequireActive(workspace);
        if (!TestApplyEnabled(workspace)) throw new WorkspaceException("AR02_PREVIEW_ONLY", "Register and select the exact external BaseProject-compatible target folder and enable Apply.", 409);
        workspaces.ValidateBootstrap(workspace);
        var latest = await generator.GenerateWorkspacePreviewAsync(metadata, preview.FreshPageId!.Value, workspace, sources, ct, stage: false, advisoryComparison: false);
        if (latest.HostFingerprint != preview.View.PlanFingerprint || manifests.Fingerprint(workspace) != preview.ManifestHash || 
            CodeGenerator.Api.Output.Writers.WorkspaceTransactionExecutor.CurrentHash(pathsPolicy.State(workspace, ".codegen/project.json")) != preview.DependencyHashes[".codegen/project.json"])
            throw new WorkspaceException("STALE_PREVIEW", "Committed metadata, registration host, output or ownership changed; regenerate.", 409);
        var rename = FreshSectionRename.Resolve(workspace, sources, manifests.Read(workspace), preview.FreshPageId.Value, latest.Files, ct);
        if (rename.Files.Length + rename.Retired.Length != preview.View.Changes.Count)
            throw new WorkspaceException("STALE_OUTPUT", "Rename dependencies changed; regenerate.", 409);
        var filesByPath = rename.Files.ToDictionary(file => file.RelativePath, StringComparer.Ordinal);
        foreach (var change in preview.View.Changes)
        {
            if (change.Operation == "Retire")
            {
                if (!rename.Retired.Any(r => r.ArtifactId == change.ArtifactId && r.RelativePath == change.RelativePath && r.AppliedHash == change.CurrentHash))
                    throw new WorkspaceException("STALE_OUTPUT", "Retirement changed; regenerate.", 409);
                continue;
            }
            var file = filesByPath.GetValueOrDefault(change.RelativePath);
            if (file is null || file.GeneratedHash != change.GeneratedHash || file.OriginalHash != change.CurrentHash ||
                WorkspaceSourceReader.Hash(preview.GeneratedBytes[change.ChangeId]) != change.GeneratedHash)
                throw new WorkspaceException("STALE_OUTPUT", "Fresh generated or current bytes changed; regenerate.", 409);
        }
        RequireActive(workspace);
    }
}
