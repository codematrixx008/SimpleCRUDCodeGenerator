using System.Text.Json;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

internal sealed record BootstrapFileDigest(string RelativePath, string Sha256, int SizeBytes);
internal sealed record BootstrapOperation(string OperationId, string WorkspaceId, int WorkspaceRevision, string ProjectId,
    string RootPath, string StageToken, bool TargetExisted, string PlanFingerprint, BootstrapFileDigest[] Files,
    string State, DateTimeOffset StartedUtc, DateTimeOffset UpdatedUtc, string? Error = null, BootstrapCopyMetrics? Metrics = null, string? RollbackId = null, string? RollbackFingerprint = null, string? ReviewFingerprint = null, bool CopyStarted = false, BootstrapCopyProgress? Progress = null, DateTimeOffset? CommittedUtc = null, bool PortableHistory = false, string? PortableSourceRevision = null, string? DirectoryIdentity = null)
{
    internal bool Pending => State is not ("Committed" or "RolledBack");
}

/// <summary>Durable operation intent, outside the target. The shared workspace lease is required for mutations.</summary>
public sealed class BootstrapOperationStore(IHostEnvironment environment)
{
    private readonly string _directory = Path.GetFullPath(Path.Combine(environment.ContentRootPath, "App_Data", "bootstrap"));

    internal BootstrapOperation? Read(WorkspaceContext workspace) => ReadPath(workspace, JournalPath(workspace.WorkspaceId));

    internal IReadOnlyList<BootstrapOperation> List(WorkspaceContext workspace)
    {
        var current = Read(workspace);
        var archive = Path.Combine(_directory, workspace.WorkspaceId + "-history");
        WorkspacePathValidator.CheckAncestors(archive);
        var result = new List<BootstrapOperation>();
        if (Directory.Exists(archive))
        {
            var entries = Directory.EnumerateFiles(archive, "*.json").Take(51).ToArray();
            if (entries.Length > 50) throw Corrupt();
            foreach (var path in entries)
            {
                var entry = ReadPath(workspace, path);
                if (entry is null || entry.State != "RolledBack" || Path.GetFileNameWithoutExtension(path) != entry.OperationId) throw Corrupt();
                if (entry.OperationId != current?.OperationId) result.Add(entry);
            }
        }
        if (current is not null) result.Add(current);
        return result.OrderByDescending(entry => entry.StartedUtc).ToArray();
    }

    private static BootstrapOperation? ReadPath(WorkspaceContext workspace, string path)
    {
        WorkspacePathValidator.CheckAncestors(path);
        if (!File.Exists(path)) return null;
        try
        {
            // Polling must not hold a Windows handle that prevents the worker's atomic journal replacement.
            using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read | FileShare.Delete);
            if (stream.Length > WorkspaceCapacity.MaximumStateBytes) throw Corrupt();
            var operation = JsonSerializer.Deserialize<BootstrapOperation>(stream, WorkspaceStore.Json);
            if (operation is null || operation.WorkspaceId != workspace.WorkspaceId || (operation.Pending && operation.WorkspaceRevision != workspace.Revision) ||
                operation.ProjectId != workspace.EffectiveProjectId || operation.RootPath != workspace.RootPath ||
                !Guid.TryParseExact(operation.OperationId, "N", out _) || !Guid.TryParseExact(operation.StageToken, "N", out _) ||
                !WorkspaceManifestStore.ValidHash(operation.PlanFingerprint) || operation.ReviewFingerprint is not null && !WorkspaceManifestStore.ValidHash(operation.ReviewFingerprint) || operation.Files is null ||
                operation.Files.Length != BaseProjectProvider.FileCount + 2 ||
                operation.PortableHistory && (string.IsNullOrWhiteSpace(operation.PortableSourceRevision) || operation.PortableSourceRevision.Length > 100) ||
                !BootstrapDirectoryIdentity.Valid(operation.DirectoryIdentity) ||
                operation.Files.Any(file => file is null || !WorkspaceManifestStore.ValidHash(file.Sha256) || file.SizeBytes < 0 || file.SizeBytes > WorkspaceCapacity.MaximumStateBytes) ||
                operation.Files.Select(file => file.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != operation.Files.Length ||
                operation.State is not ("Prepared" or "Copying" or "Verified" or "Publishing" or "Committed" or "RecoveryRequired" or "Cancelled" or "RollingBack" or "RolledBack") ||
                (operation.State is "RollingBack" or "RolledBack") && (!Guid.TryParseExact(operation.RollbackId, "N", out _) || !WorkspaceManifestStore.ValidHash(operation.RollbackFingerprint ?? "")) ||
                !operation.Files.Any(f => f.RelativePath == ".codegen/project.json") || !operation.Files.Any(f => f.RelativePath == ".codegen/manifest.json"))
                throw Corrupt();
            foreach (var file in operation.Files)
                if (file.RelativePath is not (".codegen/project.json" or ".codegen/manifest.json"))
                    WorkspacePathValidator.ValidateSourcePath(workspace, file.RelativePath);
            return operation;
        }
        catch (JsonException) { throw Corrupt(); }
    }

    internal BootstrapOperation Create(BootstrapCopyPlan plan, string operationId, bool targetExisted, string? reviewFingerprint = null, string? directoryIdentity = null)
    {
        if (!Guid.TryParseExact(operationId, "N", out _)) throw new WorkspaceException("BOOTSTRAP_OPERATION_ID", "Use a UUID without dashes.");
        if (Read(plan.Workspace) is { } old && old.State != "RolledBack") throw new WorkspaceException("BOOTSTRAP_OPERATION_EXISTS", "Inspect or recover the existing bootstrap operation.", 409);
        if (Read(plan.Workspace) is { State: "RolledBack" } rolledBack)
        {
            if (List(plan.Workspace).Any(entry => entry.OperationId == operationId || entry.RollbackId == operationId)) throw new WorkspaceException("BOOTSTRAP_REPLAY", "Choose a new operation ID after rollback.", 409);
            var archive = Path.Combine(_directory, plan.Workspace.WorkspaceId + "-history");
            WorkspacePathValidator.CheckAncestors(archive);
            Directory.CreateDirectory(archive);
            if (Directory.EnumerateFiles(archive, "*.json").Take(50).Count() >= 50)
                throw new WorkspaceException("BOOTSTRAP_HISTORY_LIMIT", "Archive reviewed bootstrap history before continuing.", 409);
            var historical = Path.Combine(archive, rolledBack.OperationId + ".json");
            WorkspacePathValidator.CheckAncestors(historical);
            if (!File.Exists(historical)) WorkspaceStore.AtomicBytes(historical, JsonSerializer.SerializeToUtf8Bytes(rolledBack, WorkspaceStore.Json));
            else if (!File.ReadAllBytes(historical).SequenceEqual(JsonSerializer.SerializeToUtf8Bytes(rolledBack, WorkspaceStore.Json))) throw Corrupt();
        }
        if (targetExisted) directoryIdentity = BootstrapDirectoryIdentity.Capture(plan.Workspace.RootPath, directoryIdentity);
        var now = DateTimeOffset.UtcNow;
        var operation = new BootstrapOperation(operationId, plan.Workspace.WorkspaceId, plan.Workspace.Revision,
            plan.Workspace.EffectiveProjectId, plan.Workspace.RootPath, Guid.NewGuid().ToString("N"), targetExisted, plan.PlanFingerprint,
            plan.Files.Select(file => new BootstrapFileDigest(file.RelativePath, file.Sha256, file.Bytes.Length)).ToArray(), "Prepared", now, now, ReviewFingerprint: reviewFingerprint, PortableHistory: true, PortableSourceRevision: BaseProjectProvider.SourceRevision, DirectoryIdentity: directoryIdentity);
        Write(operation);
        return operation;
    }

    internal BootstrapOperation BindDirectory(BootstrapOperation operation, string? identity)
    {
        if (operation.State != "Copying" || operation.DirectoryIdentity is not null && operation.DirectoryIdentity != identity)
            throw new WorkspaceException("BOOTSTRAP_DIRECTORY_IDENTITY", "Cannot change a recorded bootstrap directory identity.", 409);
        if (operation.DirectoryIdentity == identity) return operation;
        var bound = operation with { DirectoryIdentity = identity, UpdatedUtc = DateTimeOffset.UtcNow };
        Write(bound);
        return bound;
    }

    internal BootstrapOperation Transition(BootstrapOperation operation, string state, string? error = null, BootstrapCopyMetrics? metrics = null, BootstrapCopyProgress? progress = null)
    {
        var allowed = (operation.State, state) switch
        {
            ("Prepared" or "Cancelled" or "RecoveryRequired" or "Copying", "Copying") => true,
            ("Copying", "Verified") => true,
            ("Verified", "Publishing") => true,
            ("Publishing", "Committed") => true,
            ("RollingBack", "RolledBack") => true,
            ("Prepared" or "Copying" or "Verified" or "RecoveryRequired" or "Cancelled", "Cancelled") => true,
            ("Prepared" or "Copying" or "Verified" or "Publishing" or "RecoveryRequired" or "Cancelled", "RecoveryRequired") => true,
            // A verified directory must be rechecked after a restart before publishing.
            ("Verified", "Copying") => true,
            _ => false
        };
        if (!allowed) throw new WorkspaceException("BOOTSTRAP_STATE", $"Invalid bootstrap transition {operation.State} → {state}.", 409);
        var next = operation with { State = state, UpdatedUtc = DateTimeOffset.UtcNow, Error = error, Metrics = metrics ?? operation.Metrics, CopyStarted = operation.CopyStarted || state == "Copying", Progress = progress ?? operation.Progress, CommittedUtc = state == "Committed" ? DateTimeOffset.UtcNow : operation.CommittedUtc };
        Write(next);
        return next;
    }

    internal BootstrapOperation BeginRollback(BootstrapOperation operation, string rollbackId, string fingerprint)
    {
        if (operation.State != "Committed" || !Guid.TryParseExact(rollbackId, "N", out _) || !WorkspaceManifestStore.ValidHash(fingerprint) || rollbackId == operation.OperationId)
            throw new WorkspaceException("BOOTSTRAP_ROLLBACK_STATE", "Invalid reviewed initialization rollback.", 409);
        var next = operation with { State = "RollingBack", RollbackId = rollbackId, RollbackFingerprint = fingerprint, UpdatedUtc = DateTimeOffset.UtcNow };
        Write(next);
        return next;
    }

    private string JournalPath(string workspaceId)
    {
        if (!Guid.TryParseExact(workspaceId, "N", out _)) throw Corrupt();
        return Path.Combine(_directory, workspaceId + ".json");
    }

    private void Write(BootstrapOperation operation)
    {
        var path = JournalPath(operation.WorkspaceId);
        var bytes = JsonSerializer.SerializeToUtf8Bytes(operation, WorkspaceStore.Json);
        if (bytes.Length > WorkspaceCapacity.MaximumStateBytes) throw Corrupt();
        WorkspacePathValidator.CheckAncestors(path);
        Directory.CreateDirectory(_directory);
        WorkspacePathValidator.CheckAncestors(path);
        WorkspaceStore.AtomicBytes(path, bytes);
    }

    private static WorkspaceException Corrupt() => new("BOOTSTRAP_JOURNAL", "Bootstrap recovery journal is invalid. Preserve the target and inspect the recorded operation.", 409);
}
