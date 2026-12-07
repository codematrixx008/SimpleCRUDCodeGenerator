using System.Text.Json;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

// Portable evidence only, never a source of write/rollback authority. Local operation
// journal and shared write lease remain mandatory for mutating recovery.
internal sealed record BootstrapPortableRecord(int Version, string OperationId, string ProjectId,
    string SourceRevision, string PlanFingerprint, string InventoryHash, int SourceFiles, DateTimeOffset StartedUtc);

internal static class BootstrapPortableReceipt
{
    internal const string IntentPath = ".codegen/bootstrap-intent.json";
    internal const string ReceiptPath = ".codegen/bootstrap-receipt.json";
    internal const int MaximumRecordBytes = 16_384;

    internal static byte[] Bytes(BootstrapOperation operation) => JsonSerializer.SerializeToUtf8Bytes(
        new BootstrapPortableRecord(1, operation.OperationId, operation.ProjectId, operation.PortableSourceRevision ?? throw Invalid(),
            operation.PlanFingerprint, WorkspaceSourceReader.Hash(JsonSerializer.SerializeToUtf8Bytes(operation.Files, WorkspaceStore.Json)),
            operation.Files.Length - 2, operation.StartedUtc), WorkspaceStore.Json);

    internal static BootstrapCopyPlan BindIntent(BootstrapCopyPlan plan, BootstrapOperation operation) =>
        operation.PortableHistory ? plan.WithFirstFile(IntentPath, Bytes(operation)) : plan;

    internal static BootstrapFileDigest[] Expected(BootstrapOperation operation, bool receipt = true)
    {
        if (!operation.PortableHistory) return operation.Files;
        var bytes = Bytes(operation);
        var digest = new BootstrapFileDigest(IntentPath, WorkspaceSourceReader.Hash(bytes), bytes.Length);
        return receipt ? [digest, .. operation.Files, digest with { RelativePath = ReceiptPath }] : [digest, .. operation.Files];
    }

    // On the Publishing recovery boundary, the receipt may already exist if the
    // journal commit was interrupted. Only the exact operation-owned receipt is accepted.
    internal static void Complete(string root, BootstrapOperation operation)
    {
        if (!operation.PortableHistory)
        {
            BootstrapFileWriter.InspectDigests(operation.Files, root, default, true);
            return;
        }
        var path = WorkspacePathValidator.ResolveCandidate(root, ReceiptPath);
        if (File.Exists(path))
        {
            BootstrapFileWriter.InspectDigests(Expected(operation), root, default, true);
            return;
        }
        BootstrapFileWriter.InspectDigests(Expected(operation, receipt: false), root, default, true);
        // The deterministic same-volume receipt temp is recoverable if the worker
        // stopped after flush. Never replace an unexpected or partial temp file.
        var temp = Path.Combine(Path.GetDirectoryName(root)!, ".codegen-bootstrap-receipt-" + operation.StageToken + ".tmp");
        WorkspacePathValidator.CheckAncestors(temp);
        var bytes = Bytes(operation);
        if (File.Exists(temp))
        {
            if (new FileInfo(temp).Length != bytes.Length || !File.ReadAllBytes(temp).SequenceEqual(bytes)) throw Invalid();
        }
        else
        {
            using var stream = new FileStream(temp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough);
            stream.Write(bytes);
            stream.Flush(true);
        }
        path = WorkspacePathValidator.ResolveCandidate(root, ReceiptPath);
        WorkspacePathValidator.CheckAncestors(temp);
        File.Move(temp, path, false);
        RequireLocalMatch(root, operation);
    }

    // A portable intent without its exact completion receipt is not an Existing
    // workspace. An interrupted project must be recovered with its originating journal.
    internal static BootstrapPortableRecord? ReadCommitted(string root, string? projectId)
    {
        var intent = ReadBytes(root, IntentPath);
        var receipt = ReadBytes(root, ReceiptPath);
        if (intent is null && receipt is null) return null; // legacy initialization
        if (intent is null || receipt is null || !intent.SequenceEqual(receipt)) throw Invalid();
        try
        {
            var value = JsonSerializer.Deserialize<BootstrapPortableRecord>(receipt, WorkspaceStore.Json);
            if (value is null || value.Version != 1 || value.ProjectId != projectId ||
                !Guid.TryParseExact(value.OperationId, "N", out _) || !Guid.TryParseExact(value.ProjectId, "N", out _) ||
                !WorkspaceManifestStore.ValidHash(value.PlanFingerprint) || !WorkspaceManifestStore.ValidHash(value.InventoryHash) ||
                string.IsNullOrWhiteSpace(value.SourceRevision) || value.SourceRevision.Length > 100 || value.SourceFiles <= 0 ||
                value.SourceFiles > WorkspaceCapacity.MaximumArtifacts || value.StartedUtc == default) throw Invalid();
            return value;
        }
        catch (JsonException) { throw Invalid(); }
    }

    internal static void RequireLocalMatch(string root, BootstrapOperation operation)
    {
        if (!operation.PortableHistory) return;
        if (operation.DirectoryIdentity is not null) BootstrapDirectoryIdentity.Capture(root, operation.DirectoryIdentity);
        var record = ReadCommitted(root, operation.ProjectId);
        if (record?.OperationId != operation.OperationId || !Bytes(operation).SequenceEqual(ReadBytes(root, ReceiptPath) ?? [])) throw Invalid();
    }

    private static byte[]? ReadBytes(string root, string relative)
    {
        var path = WorkspacePathValidator.ResolveCandidate(root, relative);
        if (Directory.Exists(path)) throw Invalid();
        if (!File.Exists(path)) return null;
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length is <= 0 or > MaximumRecordBytes) throw Invalid();
        var bytes = new byte[(int)stream.Length];
        stream.ReadExactly(bytes);
        return bytes;
    }
    private static WorkspaceException Invalid() => new("BOOTSTRAP_PORTABLE_RECEIPT", "Portable initialization evidence is incomplete or changed. Preserve the project and recover using the originating operation journal.", 409);
}
