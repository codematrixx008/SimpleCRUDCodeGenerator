using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

public sealed class WorkspaceChangeApplyService(WorkspaceService workspaces, WorkspaceLockManager locks,
    WorkspacePreviewCache cache, WorkspacePreviewService previews, WorkspaceManifestStore manifests,
    GeneratedSnapshotStore snapshots, WorkspacePathValidator paths, WorkspaceSourceValidator validator,
    WorkspaceTransactionJournal journals, WorkspaceBackupService backups, WorkspaceTransactionExecutor executor)
{
    public async Task<WorkspaceReceipt> ApplyAsync(WorkspaceApplyRequest request, CancellationToken ct, bool freshOnly = false)
    {
        var workspace = workspaces.Get(request.WorkspaceId);
        if ((freshOnly || WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) && workspace.Mode == "Existing") &&
            (!freshOnly || !previews.FreshTestApplyEnabled(workspace)))
            throw new WorkspaceException("AR02_PREVIEW_ONLY", "BaseProject business generation is preview-only until native acceptance and the Phase 06 Apply gate.", 409);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.Get(request.WorkspaceId); // recheck bootstrap gate after acquiring the shared lease
        executor.RecoverPending(workspace);
        workspace = workspaces.Get(request.WorkspaceId);
        var requestHash = GenerationPlanner.Fingerprint(request);
        var prior = journals.Read(workspace, request.TransactionId);
        if (prior is not null)
        {
            if ((prior.Scope == FreshWorkspacePolicy.Scope) != freshOnly) throw new WorkspaceException("TRANSACTION_REPLAY", "Transaction belongs to another approval route.", 409);
            if (prior.RequestHash != requestHash) throw new WorkspaceException("TRANSACTION_REPLAY", "Transaction ID belongs to a different request.", 409);
            if (prior.State == "Committed" && prior.Receipt is not null) return prior.Receipt;
            throw new WorkspaceException("TRANSACTION_CLOSED", "Transaction did not commit. Generate a new preview and transaction ID.", 409);
        }
        var preview = cache.Get(request.PreviewId, request.WorkspaceId, request.Fingerprint);
        var freshApply = preview.IsFresh;
        if (freshApply != freshOnly || freshApply && !previews.FreshTestApplyEnabled(workspace))
            throw new WorkspaceException("FRESH_PREVIEW_REQUIRED", "Use the fresh generation approval route and configured test root.", 409);
        await previews.RevalidateAsync(preview, ct);
        if (preview.View.Diagnostics.Any(d => d.Severity == "error" && (!preview.FreshProject || d.GroupId is null))) throw new WorkspaceException("PREVIEW_DIAGNOSTICS", "Resolve preview errors before apply.");
        if (request.SelectedChangeIds is null || request.Resolutions is null || request.SelectedChangeIds.Length == 0 || request.Resolutions.Any(r => r is null) ||
            request.SelectedChangeIds.Distinct().Count() != request.SelectedChangeIds.Length ||
            request.Resolutions.Select(r => r.ChangeId).Distinct().Count() != request.Resolutions.Length)
            throw new WorkspaceException("CHANGE_SELECTION", "Select unique changes and resolutions.");
        var selected = request.SelectedChangeIds.ToHashSet(StringComparer.Ordinal);
        var knownIds = preview.View.Changes.Select(change => change.ChangeId).ToHashSet(StringComparer.Ordinal);
        var resolutions = request.Resolutions.ToDictionary(resolution => resolution.ChangeId, StringComparer.Ordinal);
        if (!selected.IsSubsetOf(knownIds) || request.Resolutions.Any(r => !selected.Contains(r.ChangeId)))
            throw new WorkspaceException("CHANGE_SELECTION", "Selection contains an unknown change.");
        if (preview.FreshProject && preview.View.Diagnostics.Any(d => d.Severity == "error" &&
            preview.View.Changes.Any(c => selected.Contains(c.ChangeId) && c.GroupId == d.GroupId)))
            throw new WorkspaceException("PROJECT_GROUP_BLOCKED", "Resolve errors in the selected project change group before Apply.");
        if (workspace.Mode == "New" && preview.View.Changes.Any(change => !selected.Contains(change.ChangeId) ||
            resolutions.GetValueOrDefault(change.ChangeId)?.Choice == "KeepCurrent"))
            throw new WorkspaceException("BOOTSTRAP_SELECTION", "Approve the complete initialization plan so the new application has all required infrastructure.");
        var hrmsCopy = WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) && workspace.Mode == "New";
        var standardModule = WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract) && workspace.Mode == "Existing";
        if (hrmsCopy && (workspace.Mode != "New" || preview.View.Changes.Any(change => change.Status != "Create" || change.CurrentHash is not null) ||
            request.Resolutions.Any(resolution => resolution.Choice is not ("Automatic" or "AcceptGenerated"))))
            throw new WorkspaceException("HRMS_COPY_ONLY", "Only complete exact-byte Base initialization to an empty destination is permitted.", 409);
        if (freshApply && preview.View.Changes.Where(c => selected.Contains(c.ChangeId)).Any(c =>
            !FreshWorkspacePolicy.AllowsSource(c.RelativePath) || (c.Operation != "Write" && !(c.Operation == "Retire" && c.Status == "Retire" && FreshWorkspacePolicy.IsSectionRename(c.ArtifactId,c.RelativePath))) || c.Status is "Unchanged" or "PreserveDeveloperChange" ||
            request.Resolutions.Any(r => r.ChangeId == c.ChangeId && (r.Choice == "KeepCurrent" || FreshWorkspacePolicy.IsShared(c.RelativePath) && r.Choice != "AcceptGenerated"))))
            throw new WorkspaceException("FRESH_SELECTION", "Select only reviewed changes; shared candidates require exact approval. Only reviewed generated section renames may retire a file.");
        var manifest = manifests.Read(workspace);
        var artifacts = new Dictionary<string, ManifestArtifact>(manifest.Artifacts, StringComparer.Ordinal);
        var writes = new List<WorkspaceWrite>();
        var pendingSnapshots = new Dictionary<string, byte[]>(StringComparer.Ordinal);
        var created = 0;
        var updated = 0;
        var skipped = 0;
        var retired = 0;
        foreach (var change in preview.View.Changes.Where(c => selected.Contains(c.ChangeId)).OrderBy(c => c.Operation == "Retire" ? 0 : 1))
        {
            var resolution = resolutions.GetValueOrDefault(change.ChangeId);
            if (resolution?.MergedContent is not null) throw new WorkspaceException("RESOLUTION_CONTENT", "Review merged content through the preview endpoint before apply.");
            var choice = resolution?.Choice ?? "Automatic";
            if (choice == "KeepCurrent") { skipped++; continue; }
            if (choice is not ("Automatic" or "AcceptGenerated" or "UseMerged")) throw new WorkspaceException("RESOLUTION_CHOICE", "Unsupported resolution.");
            if (change.Status is "Untracked" or "DeletedExternally" or "Conflict" && choice != "AcceptGenerated")
                throw new WorkspaceException("CONFLICT_UNRESOLVED", "Explicit adoption, recreate or conflict resolution is required.");
            if (change.Status == "Merge" && choice is not ("UseMerged" or "AcceptGenerated"))
                throw new WorkspaceException("MERGE_REVIEW", "Approve the merged content explicitly.");
            foreach (var required in change.RequiredChangeIds ?? [])
                if (!selected.Contains(required) || resolutions.GetValueOrDefault(required)?.Choice == "KeepCurrent")
                    throw new WorkspaceException("DEPENDENCY_SELECTION", "Select and approve the required generated dependencies.");
            if (change.Operation == "Retire")
            {
                if (choice is not ("Automatic" or "AcceptGenerated")) throw new WorkspaceException("RETIREMENT_RESOLUTION", "Approve exact retirement with its complete replacement.");
                writes.Add(new(change.RelativePath, null, change.CurrentHash));
                artifacts.Remove(change.ArtifactId);
                retired++;
                continue;
            }
            if (change.Status is "Unchanged" or "PreserveDeveloperChange" && choice == "Automatic")
            {
                // Equality does not silently adopt untracked files. For already owned files,
                // acknowledge the new generated ancestor without touching source bytes.
                if (change.Status == "Unchanged" && artifacts.ContainsKey(change.ArtifactId))
                {
                    pendingSnapshots[change.GeneratedHash] = preview.GeneratedBytes[change.ChangeId];
                    artifacts[change.ArtifactId] = new(change.ArtifactId, change.RelativePath, change.GeneratedHash,
                        change.CurrentHash!, "Generated", preview.View.PlanFingerprint);
                }
                skipped++;
                continue;
            }
            if (choice == "UseMerged" && CodeGenerator.Api.Generation.Registry.ArtifactFilePolicy.Language(change.RelativePath) == CodeGenerator.Api.Generation.Registry.ArtifactLanguage.Sql)
                throw new WorkspaceException("SQL_MERGE", "SQL review scripts require exact generated replacement.");
            if (choice == "UseMerged" && change.Status != "Merge") throw new WorkspaceException("MERGE_REVIEW", "No reviewed merge is available.");
            var bytes = choice == "UseMerged" ? preview.ProposedBytes[change.ChangeId] : preview.GeneratedBytes[change.ChangeId];
            if (change.ContentKind != "Binary" && !hrmsCopy) await validator.ValidateAsync(change.RelativePath, WorkspaceSourceReader.Decode(bytes).Text!, ct);
            var appliedHash = WorkspaceSourceReader.Hash(bytes);
            if (appliedHash != change.CurrentHash)
            {
                writes.Add(new(change.RelativePath, bytes, change.CurrentHash));
                if (change.CurrentHash is null) created++; else updated++;
            }
            else skipped++;
            // Copied infrastructure is not a generated merge ancestor. The pinned pack and
            // transaction journal retain its exact bytes; future generation cannot adopt it.
            if (!hrmsCopy) pendingSnapshots[change.GeneratedHash] = preview.GeneratedBytes[change.ChangeId];
            if (freshApply || standardModule && StandardModuleWorkspaceIntegration.IsSharedPath(change.RelativePath))
                foreach (var baseId in artifacts.Where(item => item.Value.RelativePath == change.RelativePath && item.Value.Ownership == "BaseCopy").Select(item => item.Key).ToArray())
                    artifacts.Remove(baseId); // Journal retains the original BaseCopy manifest for rollback.
            artifacts[change.ArtifactId] = new(change.ArtifactId, change.RelativePath, change.GeneratedHash,
                appliedHash, hrmsCopy ? "BaseCopy" : "Generated", preview.View.PlanFingerprint);
        }
        // Recheck after validation before recording backups. The generated ancestor is distinct from merged applied bytes.
        await previews.RevalidateAsync(preview, ct);
        if (artifacts.Count > WorkspaceCapacity.MaximumArtifacts)
            throw new WorkspaceException("STATE_CAPACITY", "Manifest exceeds the supported artifact count.");
        var nextManifest = manifest with
        {
            Version = 2,
            ProjectId = workspace.EffectiveProjectId,
            Artifacts = artifacts,
            LegacyManifestBridged = manifest.LegacyManifestBridged || File.Exists(paths.Resolve(workspace, "generation-manifest.json"))
        };
        AddState(".codegen/project.json", WorkspacePortableState.ProjectBytes(workspace));
        AddState(".codegen/manifest.json", WorkspacePortableState.ManifestBytes(nextManifest));
        backups.Preflight(workspace, request.TransactionId, writes);
        snapshots.ValidatePending(workspace, pendingSnapshots.Values);
        workspaces.ReserveBootstrap(workspace);
        foreach (var bytes in pendingSnapshots.Values) snapshots.Write(workspace, bytes);
        var journal = backups.Prepare(workspace, request.TransactionId, requestHash, writes,
            scope: freshApply ? FreshWorkspacePolicy.Scope : standardModule ? StandardModuleWorkspaceIntegration.Scope : null);
        executor.Apply(workspace, journal, ct);
        var receipt = new WorkspaceReceipt(request.TransactionId, "Committed", created, updated, skipped, 0,
            "NotRequested: compile on the trusted development host", DateTimeOffset.UtcNow, retired);
        executor.Commit(workspace, journal, receipt);
        cache.Release(preview.View.PreviewId);
        return receipt;

        void AddState(string relative, byte[] bytes)
        {
            if (bytes.Length > WorkspaceCapacity.MaximumStateBytes)
                throw new WorkspaceException("STATE_CAPACITY", "Portable state exceeds the supported reader capacity before staging.");
            var hash = WorkspaceTransactionExecutor.CurrentHash(paths.State(workspace, relative));
            if (freshApply)
            {
                var expected = relative == ".codegen/manifest.json" ? (preview.ManifestHash == "absent" ? null : preview.ManifestHash) : preview.DependencyHashes[relative];
                if (hash != expected) throw new WorkspaceException("STALE_MANIFEST", "Portable state changed after approval.", 409);
            }
            if (WorkspaceSourceReader.Hash(bytes) != hash) writes.Add(new(relative, bytes, hash));
        }
    }
}
