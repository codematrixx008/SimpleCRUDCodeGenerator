using CodeGenerator.Api.Bootstrap;
using System.Text.Json;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

public sealed class WorkspaceRollbackService(WorkspaceService workspaces, WorkspaceLockManager locks,
    WorkspaceTransactionJournal journals, WorkspaceBackupService backups, WorkspaceTransactionExecutor executor, LocalWorkspaceSetupService? setup = null,
    BootstrapOperationStore? bootstrap = null, BootstrapRollback? bootstrapRollback = null)
{
    private void RequireFreshActive(WorkspaceContext workspace)
    {
        if (!WorkspaceModes.IsOutput(workspace) && (!WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) || workspace.Mode != "Existing")) return;
        var active = setup?.Status().ActiveWorkspace;
        if (active is null || active.WorkspaceId != workspace.WorkspaceId || active.Revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Select the active external project before recovery or rollback.", 409);
    }

    private void RequireBootstrapActive(WorkspaceContext workspace)
    {
        var active = setup?.Status().ActiveWorkspace;
        if (active?.WorkspaceId != workspace.WorkspaceId || active.Revision != workspace.Revision)
            throw new WorkspaceException("STALE_WORKSPACE", "Select the active external project before initialization rollback.", 409);
    }

    private static void RejectImportedBootstrap(WorkspaceContext workspace, string transactionId)
    {
        if (BootstrapPortableReceipt.ReadCommitted(workspace.RootPath, workspace.EffectiveProjectId)?.OperationId == transactionId)
            throw new WorkspaceException("BOOTSTRAP_IMPORTED_READ_ONLY", "Imported bootstrap history is read-only. Rollback requires the originating local operation journal.", 409);
    }

    // Explicit recovery remains separate from the read-only preview operation.
    public async Task<WorkspaceContext> RecoverPendingAsync(string workspaceId, CancellationToken ct)
    {
        var workspace = workspaces.GetForSession(workspaceId);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.GetForSession(workspaceId);
        if (!WorkspaceModes.IsOutput(workspace) && bootstrap?.Read(workspace) is { State: "RollingBack" } pending && bootstrapRollback is not null)
        {
            RequireBootstrapActive(workspace);
            bootstrapRollback.Resume(workspace, pending);
            return workspaces.GetForSession(workspaceId);
        }
        workspace = WorkspaceModes.IsOutput(workspace) ? workspaces.GetForSession(workspaceId) : workspaces.Get(workspaceId);
        RequireFreshActive(workspace);
        executor.RecoverPending(workspace);
        return WorkspaceModes.IsOutput(workspace) ? workspaces.GetForSession(workspaceId) : workspaces.Get(workspaceId);
    }

    public async Task<WorkspaceRollbackPreview> PreviewAsync(string workspaceId, string transactionId, CancellationToken ct)
    {
        var workspace = workspaces.GetForSession(workspaceId);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.GetForSession(workspaceId);
        if (!WorkspaceModes.IsOutput(workspace) && bootstrap?.Read(workspace) is { } operation && operation.OperationId == transactionId && bootstrapRollback is not null)
        {
            RequireBootstrapActive(workspace);
            return bootstrapRollback.Preview(workspace, operation);
        }
        workspace = WorkspaceModes.IsOutput(workspace) ? workspaces.GetForSession(workspaceId) : workspaces.Get(workspaceId);
        RequireFreshActive(workspace);
        if (!WorkspaceModes.IsOutput(workspace)) RejectImportedBootstrap(workspace, transactionId);
        return Preview(workspace, transactionId);
    }

    public async Task<WorkspaceReceipt> ApplyAsync(string workspaceId, WorkspaceRollbackRequest request, CancellationToken ct)
    {
        var workspace = workspaces.GetForSession(workspaceId);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = workspaces.GetForSession(workspaceId);
        if (!WorkspaceModes.IsOutput(workspace) && bootstrap?.Read(workspace) is { } bootstrapOperation && bootstrapOperation.OperationId == request.TransactionId && bootstrapRollback is not null)
        {
            RequireBootstrapActive(workspace);
            return bootstrapRollback.Apply(workspace, bootstrapOperation, request);
        }
        workspace = WorkspaceModes.IsOutput(workspace) ? workspaces.GetForSession(workspaceId) : workspaces.Get(workspaceId);
        RequireFreshActive(workspace);
        if (!WorkspaceModes.IsOutput(workspace)) RejectImportedBootstrap(workspace, request.TransactionId);
        executor.RecoverPending(workspace);
        workspace = WorkspaceModes.IsOutput(workspace) ? workspaces.GetForSession(workspaceId) : workspaces.Get(workspaceId);
        var requestHash = GenerationPlanner.Fingerprint(request);
        var prior = journals.Read(workspace, request.RollbackId);
        if (prior is not null)
        {
            if (prior.RequestHash == requestHash && prior.State == "Committed" && prior.Receipt is not null) return prior.Receipt;
            throw new WorkspaceException("ROLLBACK_REPLAY", "Rollback transaction already exists with a different request or state.", 409);
        }
        var preview = Preview(workspace, request.TransactionId);
        if (preview.Fingerprint != request.Fingerprint)
            throw new WorkspaceException("ROLLBACK_CONFLICT", "Workspace changed since rollback preview. Refresh the review.", 409);
        var source = journals.Read(workspace, request.TransactionId)!;
        var selected = request.SelectedPaths ?? preview.Paths;
        if ((source.Scope is "FreshAR02" or "GenerationOnly") && request.SelectedPaths is not null)
            throw new WorkspaceException("ROLLBACK_SELECTION", "Fresh generation rollback restores the complete reviewed operation and ownership state.");
        if (source.Scope == StandardModuleWorkspaceIntegration.Scope && source.Operations.Any(operation =>
            operation.BeforeHash is not null && operation.AfterHash is null) && selected.Length != preview.Paths.Length)
            throw new WorkspaceException("ROLLBACK_SELECTION", "A retired-contract replacement requires complete source rollback so consumers and contracts remain coherent.");
        if (selected.Length == 0 || selected.Distinct(StringComparer.Ordinal).Count() != selected.Length ||
            selected.Any(path => !preview.Paths.Contains(path, StringComparer.Ordinal)) ||
            (!preview.SupportsSelection && selected.Length != preview.Paths.Length))
            throw new WorkspaceException("ROLLBACK_SELECTION", "Select paths from this operation. Older history requires complete rollback.");
        if (preview.Conflicts.Any(path => selected.Contains(path, StringComparer.Ordinal)))
            throw new WorkspaceException("ROLLBACK_CONFLICT", "Selected files changed after Apply. Preserve current edits.", 409);
        var writes = source.Operations.Reverse().Where(operation => selected.Contains(operation.RelativePath, StringComparer.Ordinal))
            .Select(operation => new WorkspaceWrite(operation.RelativePath,
                operation.BackupName is null ? null : journals.ReadBlob(workspace, source.TransactionId, operation.BackupName, operation.BeforeHash!),
                operation.AfterHash)).ToList();
        if (source.Scope == StandardModuleWorkspaceIntegration.Scope)
        {
            // Restore ownership only for selected source paths; preserve later installations and portable identity.
            var manifestPath = journals.ResolveOperation(workspace, ".codegen/manifest.json");
            var currentBytes = File.ReadAllBytes(manifestPath);
            var currentManifest = JsonSerializer.Deserialize<WorkspaceManifest>(currentBytes, WorkspaceStore.Json)
                ?? throw new WorkspaceException("MANIFEST_CORRUPT", "Current manifest is invalid.");
            var operation = source.Operations.Single(o => o.RelativePath == ".codegen/manifest.json");
            var before = operation.BackupName is null ? null : JsonSerializer.Deserialize<WorkspaceManifest>(
                journals.ReadBlob(workspace, source.TransactionId, operation.BackupName, operation.BeforeHash!), WorkspaceStore.Json);
            var ownership = new Dictionary<string, ManifestArtifact>(currentManifest.Artifacts, StringComparer.Ordinal);
            foreach (var id in ownership.Where(item => selected.Contains(item.Value.RelativePath, StringComparer.Ordinal)).Select(item => item.Key).ToArray())
                ownership.Remove(id);
            foreach (var item in before?.Artifacts.Values.Where(item => selected.Contains(item.RelativePath, StringComparer.Ordinal)) ?? [])
                ownership[item.ArtifactId] = item;
            writes.Add(new(".codegen/manifest.json", JsonSerializer.SerializeToUtf8Bytes(currentManifest with { Artifacts = ownership }, WorkspaceStore.Json),
                WorkspaceSourceReader.Hash(currentBytes)));
        }
        var journal = backups.Prepare(workspace, request.RollbackId, requestHash, writes, request.TransactionId, source.Scope);
        executor.Apply(workspace, journal, ct);
        var receipt = new WorkspaceReceipt(request.RollbackId, "Committed", 0, writes.Count, 0, 0,
            "NotRequested: rollback restored exact original bytes", DateTimeOffset.UtcNow);
        executor.Commit(workspace, journal, receipt);
        return receipt;
    }

    private WorkspaceRollbackPreview Preview(WorkspaceContext workspace, string transactionId)
    {
        var journal = journals.Read(workspace, transactionId) ?? throw new WorkspaceException("TRANSACTION_NOT_FOUND", "Unknown transaction.", 404);
        if (journal.State != "Committed") throw new WorkspaceException("ROLLBACK_STATE", "Only a committed transaction can be rolled back.");
        var current = journal.Operations.Where(o => journal.Scope != "GMG" || !o.RelativePath.StartsWith(".codegen/", StringComparison.Ordinal)).Select(o => new
        {
            o.RelativePath,
            Hash = WorkspaceTransactionExecutor.CurrentHash(journals.ResolveOperation(workspace, o.RelativePath)),
            o.AfterHash
        }).ToArray();
        return new(transactionId, GenerationPlanner.Fingerprint(new { journal, current }), current.Select(p => p.RelativePath).ToArray(),
            current.Where(p => p.Hash != p.AfterHash).Select(p => p.RelativePath).ToArray(), journal.Scope is "Department" or "GMG" && !journal.Operations.Any(operation => operation.BeforeHash is not null && operation.AfterHash is null));
    }
}
