using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

internal static class StagingFileWriter
{
    public static async Task<GenerationResult> WriteAsync(string serverRoot, GenerationMetadata metadata, IReadOnlyList<GeneratedFile> files, CancellationToken ct, object? registration = null)
    {
        var run = await WriteCoreAsync(serverRoot, $"page-{metadata.PageId}", files, ct, new
        {
            metadata.PageId, metadata.Revision, metadata.TableId, metadata.ModuleKey, MetadataSource = "ApplicationMetadataOnly", Status = "AR02StandardCrudPreview_NotApplicableToTarget", Registration = registration,
            Files = ManifestFiles(files), metadata.ReviewNotes
        });
        return new GenerationResult(metadata.PageId, metadata.Revision, run, files.Select(f => f.RelativePath).ToArray(), metadata.ReviewNotes);
    }

    public static Task<string> WriteProjectAsync(string serverRoot, IReadOnlyList<GeneratedFile> files, CancellationToken ct, object project) =>
        WriteCoreAsync(serverRoot, "project", files, ct, new
        {
            Scope = "Project", MetadataSource = "ApplicationMetadataOnly", Status = "PGWProjectPreview", Project = project, Files = ManifestFiles(files)
        });

    // The directory is obtained from the validated private workspace registration, not from an API path.
    internal static Task<string> WriteOutputAsync(string privateWorkspaceRoot, IReadOnlyList<GeneratedFile> files,
        CancellationToken ct, object output) => WriteCoreAsync(privateWorkspaceRoot, "output", files, ct, new
        {
            Scope = "Project", MetadataSource = "ApplicationMetadataOnly", Status = "GenerationOnlyPreview", Output = output, Files = ManifestFiles(files)
        }, outputOnly: true);

    private static object ManifestFiles(IReadOnlyList<GeneratedFile> files) => files.Select(f => new
    {
        f.TemplateId, f.RelativePath, f.OwnerDesignPageId, Sha256 = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(f.Content)))
    }).ToArray();

    private static async Task<string> WriteCoreAsync(string serverRoot, string prefix, IReadOnlyList<GeneratedFile> files, CancellationToken ct, object manifest, bool outputOnly = false)
    {
        var root = Path.Combine(Path.GetFullPath(serverRoot), outputOnly ? "staging" : "GeneratedOutput");
        // Reject linked/reparse-point ancestors: the preview must not redirect into a target workspace.
        for (DirectoryInfo? dir = new(root); dir is not null; dir = dir.Parent)
            if (dir.Exists && (dir.Attributes & FileAttributes.ReparsePoint) != 0) throw new InvalidOperationException("Linked staging directory: " + dir.FullName);
        Directory.CreateDirectory(root);
        // Bound completed and interrupted runs; no automatic deletion of reviewed evidence.
        if (Directory.EnumerateDirectories(root).Take(128).Count() >= 128 || files.Sum(file => (long)Encoding.UTF8.GetByteCount(file.Content)) > 128_000_000)
            throw new InvalidOperationException("Staging capacity reached. Archive reviewed GeneratedOutput runs before continuing.");
        var run = Path.Combine(root, $"{prefix}-{Guid.NewGuid():N}");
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
                if ((segments.Length < 2 && !(outputOnly && FreshWorkspacePolicy.IsOutputBundle(file.RelativePath))) ||
                    (outputOnly && !FreshWorkspacePolicy.AllowsOutputSource(file.RelativePath)) || segments.Any(s => s.Length == 0 || s is "." or ".." || s.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('_' or '-' or '.'))) ||
                    !paths.Add(file.RelativePath)) throw new InvalidOperationException("Unsafe or duplicate output path: " + file.RelativePath);
                var path = Path.Combine(pending, Path.Combine(segments));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await File.WriteAllTextAsync(path, file.Content, new UTF8Encoding(false), ct);
            }
            var pendingManifest = Path.Combine(pending, "preview-manifest.json.pending");
            await File.WriteAllTextAsync(pendingManifest, JsonSerializer.Serialize(manifest, new JsonSerializerOptions { WriteIndented = true }), ct);
            ct.ThrowIfCancellationRequested();
            await PublishAsync(pendingManifest, Path.Combine(run, "preview-manifest.json"), ct);
            return run;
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
                throw new WorkspaceException("PREVIEW_STAGING_IO", outputOnly
                    ? "Private output preview staging failed. No output folder files were modified. Check API logs and workspace storage."
                    : $"Preview staging failed in '{root}' (0x{error.HResult:X8}). The target project was not modified. Check API logs and access to GeneratedOutput, then generate again.");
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
