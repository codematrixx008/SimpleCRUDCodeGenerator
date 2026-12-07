using System.Diagnostics;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Bootstrap;

internal sealed record BootstrapCopyProgress(int CompletedFiles, int TotalFiles, long CompletedBytes);
internal sealed record BootstrapCopyMetrics(int FilesWritten, long BytesWritten, long CopyMs, long VerifyMs);

/// <summary>Single-write copy core. Caller owns the private empty directory and durable recovery lifecycle.
/// This class never publishes, overwrites or recursively deletes a destination.</summary>
internal static class BootstrapFileWriter
{
    internal static BootstrapCopyMetrics CopyToEmptyDirectory(BootstrapCopyPlan plan, string destination,
        CancellationToken ct, Action<BootstrapCopyProgress>? progress = null)
    {
        destination = Path.GetFullPath(destination);
        WorkspacePathValidator.CheckAncestors(destination);
        if (!Directory.Exists(destination) || Directory.EnumerateFileSystemEntries(destination).Any())
            throw new WorkspaceException("BOOTSTRAP_STAGE_NOT_EMPTY", "Copy requires a private, existing empty directory.", 409);
        return CopyMissing(plan, destination, new(StringComparer.Ordinal), ct, progress);
    }

    // Recovery only: exact completed files are retained. Unexpected or partial/edited
    // files are conflicts, never overwritten or deleted. No recursive deletion is used.
    internal static BootstrapCopyMetrics ResumeVerifiedCopy(BootstrapCopyPlan plan, string destination,
        CancellationToken ct, Action<BootstrapCopyProgress>? progress = null) =>
        CopyMissing(plan, destination, InspectDirectory(plan, destination, ct, requireComplete: false), ct, progress);

    private static BootstrapCopyMetrics CopyMissing(BootstrapCopyPlan plan, string destination, HashSet<string> existing,
        CancellationToken ct, Action<BootstrapCopyProgress>? progress)
    {
        var timer = Stopwatch.StartNew();
        var completed = existing.Count;
        var written = 0;
        long bytes = plan.Files.Where(file => existing.Contains(file.RelativePath)).Sum(file => (long)file.Bytes.Length);
        long writtenBytes = 0;
        progress?.Invoke(new(completed, plan.Files.Count, bytes));
        var preparedDirectories = new HashSet<string>(StringComparer.Ordinal);
        foreach (var file in plan.Files)
        {
            ct.ThrowIfCancellationRequested();
            if (existing.Contains(file.RelativePath)) continue;
            var parentIndex = file.RelativePath.LastIndexOf('/');
            if (parentIndex >= 0)
            {
                var relativeParent = file.RelativePath[..parentIndex];
                if (preparedDirectories.Add(relativeParent))
                {
                    var parent = WorkspacePathValidator.ResolveCandidate(destination, relativeParent);
                    Directory.CreateDirectory(parent);
                }
            }
            // Still recheck every actual write path, including existing ancestor links and case aliases.
            var path = WorkspacePathValidator.ResolveCandidate(destination, file.RelativePath);
            using (var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
            {
                stream.Write(file.Bytes);
                stream.Flush(true);
            }
            bytes += file.Bytes.Length;
            writtenBytes += file.Bytes.Length;
            written++;
            completed++;
            progress?.Invoke(new(completed, plan.Files.Count, bytes));
        }
        var copyMs = timer.ElapsedMilliseconds;
        timer.Restart();
        VerifyDirectory(plan, destination, ct);
        return new(written, writtenBytes, copyMs, timer.ElapsedMilliseconds);
    }

    internal static void VerifyDirectory(BootstrapCopyPlan plan, string directory, CancellationToken ct) =>
        _ = InspectDirectory(plan, directory, ct, requireComplete: true);

    private static HashSet<string> InspectDirectory(BootstrapCopyPlan plan, string directory, CancellationToken ct, bool requireComplete) =>
        InspectDigests(plan.Files.Select(file => new BootstrapFileDigest(file.RelativePath, file.Sha256, file.Bytes.Length)), directory, ct, requireComplete);

    internal static HashSet<string> InspectDigests(IEnumerable<BootstrapFileDigest> files, string directory, CancellationToken ct, bool requireComplete)
    {
        directory = Path.GetFullPath(directory);
        WorkspacePathValidator.CheckAncestors(directory);
        var expected = files.ToDictionary(file => file.RelativePath, StringComparer.Ordinal);
        var expectedDirectories = new HashSet<string>(StringComparer.Ordinal);
        foreach (var relative in expected.Keys)
        {
            var parent = relative.LastIndexOf('/');
            while (parent >= 0)
            {
                expectedDirectories.Add(relative[..parent]);
                parent = relative.LastIndexOf('/', parent - 1);
            }
        }
        var seen = new HashSet<string>(StringComparer.Ordinal);
        var pending = new Stack<string>();
        pending.Push(directory);
        while (pending.TryPop(out var current))
        {
            ct.ThrowIfCancellationRequested();
            WorkspacePathValidator.CheckAncestors(current);
            foreach (var entry in Directory.EnumerateFileSystemEntries(current))
            {
                ct.ThrowIfCancellationRequested();
                var relative = Path.GetRelativePath(directory, entry).Replace(Path.DirectorySeparatorChar, '/');
                var safePath = WorkspacePathValidator.ResolveCandidate(directory, relative);
                if (Directory.Exists(safePath))
                {
                    if (!expectedDirectories.Contains(relative)) throw Unexpected(relative);
                    pending.Push(safePath);
                    continue;
                }
                if (!expected.TryGetValue(relative, out var file) || !seen.Add(relative)) throw Unexpected(relative);
                using var stream = new FileStream(safePath, FileMode.Open, FileAccess.Read, FileShare.Read);
                if (stream.Length != file.SizeBytes || Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(stream)).ToLowerInvariant() != file.Sha256)
                    throw new WorkspaceException("BOOTSTRAP_COPY_INTEGRITY", "Copied file does not match reviewed bytes: " + relative, 409);
            }
        }
        if (requireComplete && seen.Count != expected.Count) throw new WorkspaceException("BOOTSTRAP_COPY_INTEGRITY", "Copied inventory is incomplete.", 409);
        return seen;
    }

    private static WorkspaceException Unexpected(string relative) => new("BOOTSTRAP_COPY_CONFLICT", "Unexpected entry; preserve it: " + relative, 409);
}
