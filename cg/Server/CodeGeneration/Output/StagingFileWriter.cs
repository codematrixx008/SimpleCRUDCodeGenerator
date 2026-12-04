using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

internal static class StagingFileWriter
{
    public static async Task<GenerationResult> WriteAsync(string serverRoot, GenerationMetadata metadata, IReadOnlyList<GeneratedFile> files, CancellationToken ct, object? registration = null)
    {
        var root = Path.Combine(Path.GetFullPath(serverRoot), "GeneratedOutput");
        // Reject linked/reparse-point ancestors: the preview must not redirect into a target workspace.
        for (DirectoryInfo? dir = new(root); dir is not null; dir = dir.Parent)
            if (dir.Exists && (dir.Attributes & FileAttributes.ReparsePoint) != 0) throw new InvalidOperationException("Linked staging directory: " + dir.FullName);
        Directory.CreateDirectory(root);
        // Bound completed and interrupted runs; no automatic deletion of reviewed evidence.
        if (Directory.EnumerateDirectories(root).Take(128).Count() >= 128 || files.Sum(file => (long)Encoding.UTF8.GetByteCount(file.Content)) > 128_000_000)
            throw new InvalidOperationException("Staging capacity reached. Archive reviewed GeneratedOutput runs before continuing.");
        var run = Path.Combine(root, $"page-{metadata.PageId}-{Guid.NewGuid():N}");
        // No consumer receives this unique directory until its manifest is committed.
        // Publishing the manifest avoids renaming a populated directory watched by VS.
        var pending = run;
        if (Directory.Exists(run)) throw new IOException("Staging collision.");
        Directory.CreateDirectory(pending);
        try
        {
            var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var file in files)
            {
                ct.ThrowIfCancellationRequested();
                var segments = file.RelativePath.Split('/');
                if (segments.Length < 2 || segments.Any(s => s.Length == 0 || s is "." or ".." || s.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('_' or '-' or '.'))) ||
                    !paths.Add(file.RelativePath)) throw new InvalidOperationException("Unsafe or duplicate output path: " + file.RelativePath);
                var path = Path.Combine(pending, Path.Combine(segments));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await File.WriteAllTextAsync(path, file.Content, new UTF8Encoding(false), ct);
            }
            var result = new GenerationResult(metadata.PageId, metadata.Revision, run, files.Select(f => f.RelativePath).ToArray(), metadata.ReviewNotes);
            var pendingManifest = Path.Combine(pending, "preview-manifest.json.pending");
            await File.WriteAllTextAsync(pendingManifest, JsonSerializer.Serialize(new
            {
                metadata.PageId, metadata.Revision, metadata.TableId, metadata.ModuleKey, MetadataSource = "ApplicationMetadataOnly", Status = "AR02StandardCrudPreview_NotApplicableToTarget", Registration = registration,
                Files = files.Select(f => new { f.TemplateId, f.RelativePath, f.OwnerDesignPageId, Sha256 = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(f.Content))) }), metadata.ReviewNotes
            }, new JsonSerializerOptions { WriteIndented = true }), ct);
            ct.ThrowIfCancellationRequested();
            await PublishAsync(pendingManifest, Path.Combine(run, "preview-manifest.json"), ct);
            return result;
        }
        catch (Exception error)
        {
            // Cleanup must never replace the original publication error.
            try { if (Directory.Exists(pending)) Directory.Delete(pending, true); }
            catch (Exception cleanup) when (cleanup is IOException or UnauthorizedAccessException)
            { System.Diagnostics.Trace.TraceError("Preview cleanup failed for {0}: {1}", pending, cleanup); }
            if (error is IOException or UnauthorizedAccessException)
            {
                System.Diagnostics.Trace.TraceError("Preview staging failed for {0}: {1}", pending, error);
                throw new WorkspaceException("PREVIEW_STAGING_IO", $"Preview staging failed in '{root}' (0x{error.HResult:X8}). The target project was not modified. Check API logs and access to GeneratedOutput, then generate again.");
            }
            throw;
        }
    }

    // Retry brief Windows scanner sharing denials during manifest publication.
    // The final manifest is the completion marker; never overwrite one.
    internal static async Task PublishAsync(string pending, string run, CancellationToken ct,
        Action<string, string>? move = null, Func<TimeSpan, CancellationToken, Task>? delay = null)
    {
        move ??= File.Move;
        delay ??= Task.Delay;
        for (var attempt = 0; ; attempt++)
        {
            ct.ThrowIfCancellationRequested();
            try { move(pending, run); return; }
            catch (Exception ex) when (attempt < 6 && OperatingSystem.IsWindows() &&
                ex is IOException or UnauthorizedAccessException &&
                (ex.HResult & 0xFFFF) is 5 or 32 or 33 && !File.Exists(run))
            {
                System.Diagnostics.Trace.TraceWarning("Preview manifest publication retry {0}: {1} -> {2}; HRESULT 0x{3:X8}", attempt + 1, pending, run, ex.HResult);
                await delay(TimeSpan.FromMilliseconds(100 * (1 << attempt)), ct);
            }
        }
    }
}
