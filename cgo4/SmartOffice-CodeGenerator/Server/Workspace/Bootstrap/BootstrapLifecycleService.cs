using System.Collections.Concurrent;
using System.IO.Compression;
using System.Text;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

public sealed record BootstrapPlanView(string PlanId, string WorkspaceId, int WorkspaceRevision, string Fingerprint,
    string BaseProjectVersion, string SourceRevision, string TargetPath, int FileCount, long TotalBytes, bool TargetExists,
    DateTimeOffset ExpiresUtc, string? SourceRoot = null);
public sealed record BootstrapFileView(int FileId, string RelativePath, string Sha256, int SizeBytes, string ContentKind);
public sealed record BootstrapFileContent(BootstrapFileView File, string? Content);
public sealed record BootstrapStartRequest(string PlanId, string Fingerprint, int ExpectedWorkspaceRevision, string OperationId);
public sealed record BootstrapStatusView(string OperationId, string WorkspaceId, string State, bool Running, bool CanCancel,
    int TotalFiles, int CompletedFiles, long TotalBytes, long CompletedBytes, long ElapsedMs, long? CopyMs, long? VerifyMs, string? Error, bool ProgressKnown);

/// <summary>Lightweight review plans contain descriptors only, never retained source bytes. Start
/// rebuilds and verifies the reviewed inventory under the same write lease used by existing Apply.</summary>
public sealed class BootstrapLifecycleService(WorkspaceService workspaces, WorkspaceStore registrations,
    WorkspacePathValidator paths, WorkspaceLockManager locks, BootstrapOperationStore operations,
    BootstrapOperationRunner runner, WorkspaceCapacityLimits limits)
{
    private sealed record Review(BootstrapPlanView View, BootstrapFileView[] Files, string? DirectoryIdentity);
    private readonly ConcurrentDictionary<string, Review> _reviews = new(StringComparer.Ordinal);
    private readonly object _reviewGate = new();

    public async Task<BootstrapPlanView> PrepareAsync(string id, CancellationToken ct)
    {
        var workspace = Active(id);
        using var lease = await locks.AcquireAsync(workspace, ct);
        workspace = Active(id);
        EnsureNew(workspace);
        if (operations.Read(workspace) is { Pending: true }) throw Pending();
        var targetExists = ValidateEmptyTarget(workspace);
        var directoryIdentity = targetExists ? BootstrapDirectoryIdentity.Capture(workspace.RootPath) : null;
        var source = paths.RequireBootstrapSourceRoot(workspace.RootPath);
        var plan = BootstrapCopyPlan.Prepare(workspace, source, limits, ct);
        var view = new BootstrapPlanView(Guid.NewGuid().ToString("N"), id, workspace.Revision, Fingerprint(plan, targetExists, directoryIdentity),
            "AR03", BaseProjectProvider.SourceRevision, workspace.RootPath, plan.SourceFileCount, plan.SourceBytes, targetExists, DateTimeOffset.UtcNow.AddMinutes(10), source);
        var files = plan.Files.Take(plan.SourceFileCount).Select((file, i) => new BootstrapFileView(i, file.RelativePath, file.Sha256, file.Bytes.Length,
            ArtifactFilePolicy.Kind(file.RelativePath).ToString())).ToArray();
        lock (_reviewGate)
        {
            foreach (var old in _reviews.Where(pair => pair.Value.View.ExpiresUtc <= DateTimeOffset.UtcNow || pair.Value.View.WorkspaceId == id).ToArray()) _reviews.TryRemove(old.Key, out _);
            if (_reviews.Count >= limits.Previews) throw new WorkspaceException("BOOTSTRAP_PLAN_LIMIT", "Too many active initialization reviews.", 409);
            _reviews[view.PlanId] = new(view, files, directoryIdentity);
        }
        return view;
    }

    public IReadOnlyList<BootstrapFileView> Files(string id, string planId) => ReviewFor(id, planId).Files;

    public BootstrapFileContent Content(string id, string planId, int fileId)
    {
        var review = ReviewFor(id, planId);
        if (fileId < 0 || fileId >= review.Files.Length) throw new WorkspaceException("BOOTSTRAP_FILE", "Unknown reviewed file.", 404);
        var file = review.Files[fileId];
        var bytes = ReadReviewedFile(review, file);
        if (file.ContentKind == "Binary") return new(file, null);
        try { return new(file, new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF')); }
        catch (DecoderFallbackException) { return new(file with { ContentKind = "Binary" }, null); }
    }

    public byte[] DownloadFile(string id, string planId, int fileId, out string name)
    {
        var review = ReviewFor(id, planId);
        if (fileId < 0 || fileId >= review.Files.Length) throw new WorkspaceException("BOOTSTRAP_FILE", "Unknown reviewed file.", 404);
        var file = review.Files[fileId];
        name = Path.GetFileName(file.RelativePath);
        return ReadReviewedFile(review, file);
    }

    public byte[] Download(string id, string planId, CancellationToken ct)
    {
        var review = ReviewFor(id, planId);
        var workspace = Active(id);
        var source = paths.RequireBootstrapSourceRoot(workspace.RootPath);
        var plan = BootstrapCopyPlan.Prepare(workspace, source, limits, ct);
        if (source != review.View.SourceRoot || Fingerprint(plan, review.View.TargetExists, review.DirectoryIdentity) != review.View.Fingerprint) throw Stale();
        using var output = new MemoryStream();
        using (var zip = new ZipArchive(output, ZipArchiveMode.Create, true))
            foreach (var file in plan.Files.Take(plan.SourceFileCount))
            {
                ct.ThrowIfCancellationRequested();
                using var entry = zip.CreateEntry(file.RelativePath, CompressionLevel.Fastest).Open();
                entry.Write(file.Bytes);
            }
        return output.ToArray();
    }

    public async Task<BootstrapStatusView> StartAsync(string id, BootstrapStartRequest request, CancellationToken ct)
    {
        var workspace = Active(id);
        if (workspace.Revision != request.ExpectedWorkspaceRevision) throw Stale();
        if (!Guid.TryParseExact(request.OperationId, "N", out _)) throw new WorkspaceException("BOOTSTRAP_OPERATION_ID", "Use a UUID without dashes.");
        // Read-only duplicate acknowledgement while the worker holds the write lease.
        if (operations.Read(workspace) is { } prior && prior.OperationId == request.OperationId && prior.State != "RolledBack")
        {
            if (prior.ReviewFingerprint != request.Fingerprint) throw Stale();
            return runner.Status(prior);
        }
        var review = ReviewFor(id, request.PlanId);
        if (request.Fingerprint != review.View.Fingerprint) throw Stale();
        IDisposable? lease = await locks.AcquireAsync(workspace, ct);
        try
        {
            workspace = Active(id);
            if (operations.Read(workspace) is { } current && current.State != "RolledBack")
            {
                if (current.OperationId == request.OperationId && current.ReviewFingerprint == request.Fingerprint) return runner.Status(current);
                throw Pending();
            }
            EnsureNew(workspace);
            var targetExists = ValidateEmptyTarget(workspace);
            var directoryIdentity = targetExists ? BootstrapDirectoryIdentity.Capture(workspace.RootPath) : null;
            var source = paths.RequireBootstrapSourceRoot(workspace.RootPath);
            var plan = BootstrapCopyPlan.Prepare(workspace, source, limits, ct);
            if (source != review.View.SourceRoot || Fingerprint(plan, targetExists, directoryIdentity) != request.Fingerprint) throw Stale();
            var operation = operations.Create(plan, request.OperationId, targetExists, request.Fingerprint, directoryIdentity);
            runner.Enqueue(plan, operation, lease);
            lease = null; // the worker owns the same shared write lease until it completes
            return runner.Status(operation);
        }
        finally { lease?.Dispose(); }
    }

    public async Task<BootstrapStatusView> RecoverAsync(string id, CancellationToken ct)
    {
        var workspace = Active(id);
        var operation = operations.Read(workspace) ?? throw new WorkspaceException("BOOTSTRAP_OPERATION_NOT_FOUND", "No initialization operation exists.", 404);
        if (runner.IsRunning(operation)) return runner.Status(operation);
        IDisposable? lease = await locks.AcquireAsync(workspace, ct);
        try
        {
            workspace = Active(id);
            operation = operations.Read(workspace) ?? throw Pending();
            if (!operation.Pending) return runner.Status(operation);
            if (operation.State == "RollingBack") throw new WorkspaceException("BOOTSTRAP_ROLLBACK_PENDING", "Use reviewed rollback recovery for this operation.", 409);
            // Registration is the original New identity; partial portable state is not trusted.
            var plan = BootstrapCopyPlan.Prepare(registrations.Get(id), paths.RequireBootstrapSourceRoot(workspace.RootPath), limits, ct);
            if (operation.PlanFingerprint != plan.PlanFingerprint || !operation.Files.SequenceEqual(plan.Files.Select(file => new BootstrapFileDigest(file.RelativePath, file.Sha256, file.Bytes.Length))))
                throw Stale();
            runner.Enqueue(plan, operation, lease);
            lease = null;
            return runner.Status(operation);
        }
        finally { lease?.Dispose(); }
    }

    public BootstrapStatusView? ActiveOperation(string id)
    {
        var workspace = Active(id);
        var operation = operations.Read(workspace);
        return operation is null ? null : runner.Status(operation);
    }
    public BootstrapStatusView Status(string id, string operationId)
    {
        var operation = operations.Read(Active(id));
        if (operation is null || operation.OperationId != operationId) throw new WorkspaceException("BOOTSTRAP_OPERATION_NOT_FOUND", "Unknown initialization operation.", 404);
        return runner.Status(operation);
    }
    public BootstrapStatusView Cancel(string id, string operationId)
    {
        var operation = operations.Read(Active(id));
        if (operation is null || operation.OperationId != operationId) throw new WorkspaceException("BOOTSTRAP_OPERATION_NOT_FOUND", "Unknown initialization operation.", 404);
        runner.Cancel(operation);
        return runner.Status(operation);
    }

    private WorkspaceContext Active(string id)
    {
        var workspace = workspaces.GetForSession(id);
        if (WorkspaceModes.IsOutput(workspace)) throw new WorkspaceException("BOOTSTRAP_CONTRACT", "Generation Only cannot bootstrap.", 409);
        if (registrations.ReadActiveId() != id || !paths.LocalSetupEnabled) throw new WorkspaceException("STALE_WORKSPACE", "Select the active local project.", 409);
        return workspace;
    }
    private static void EnsureNew(WorkspaceContext workspace)
    {
        if (workspace.Mode != "New" || workspace.TargetContract != WorkspaceTargetContract.BaseProject) throw new WorkspaceException("BOOTSTRAP_CONTRACT", "Dedicated initialization supports only New AR03 workspaces.", 409);
    }
    private bool ValidateEmptyTarget(WorkspaceContext workspace)
    {
        var root = paths.Root(workspace.RootPath);
        if (File.Exists(root) || Directory.Exists(root) && Directory.EnumerateFileSystemEntries(root).Any()) throw new WorkspaceException("BOOTSTRAP_PUBLICATION_CONFLICT", "New target must be empty.", 409);
        if (!Directory.Exists(root) && !Directory.Exists(Path.GetDirectoryName(root))) throw new WorkspaceException("BOOTSTRAP_PUBLICATION_CONFLICT", "Create the target parent directory first.", 409);
        return Directory.Exists(root);
    }
    private Review ReviewFor(string id, string planId)
    {
        var workspace = Active(id);
        EnsureNew(workspace);
        if (!_reviews.TryGetValue(planId, out var review) || review.View.WorkspaceId != id || review.View.WorkspaceRevision != workspace.Revision || review.View.ExpiresUtc <= DateTimeOffset.UtcNow) throw Stale();
        return review;
    }
    private byte[] ReadReviewedFile(Review review, BootstrapFileView file)
    {
        var source = paths.RequireBootstrapSourceRoot(review.View.TargetPath);
        if (source != review.View.SourceRoot) throw Stale();
        var entry = BaseProjectProvider.ReadInventory(source).SingleOrDefault(entry => entry.RelativePath == file.RelativePath);
        if (entry is null || entry.Sha256 != file.Sha256 || entry.SizeBytes != file.SizeBytes) throw Stale();
        return BaseProjectProvider.ReadVerifiedFile(source, entry);
    }
    private static string Fingerprint(BootstrapCopyPlan plan, bool targetExists, string? directoryIdentity) => GenerationPlanner.Fingerprint(new
    {
        plan.Workspace.WorkspaceId, plan.Workspace.Revision, plan.Workspace.RootPath, plan.Workspace.EffectiveProjectId,
        targetExists, directoryIdentity, plan.PlanFingerprint, files = plan.Files.Select(file => new { file.RelativePath, file.Sha256, sizeBytes = file.Bytes.Length }).ToArray()
    });
    private static WorkspaceException Stale() => new("BOOTSTRAP_STALE_PLAN", "Initialization review changed or expired. Prepare again.", 409);
    private static WorkspaceException Pending() => new("BOOTSTRAP_PENDING", "Inspect or recover the pending initialization before continuing.", 409);
}
