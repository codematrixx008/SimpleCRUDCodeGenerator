using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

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
        var pending = run + ".pending";
        if (Directory.Exists(run) || Directory.Exists(pending)) throw new IOException("Staging collision.");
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
            await File.WriteAllTextAsync(Path.Combine(pending, "preview-manifest.json"), JsonSerializer.Serialize(new
            {
                metadata.PageId, metadata.Revision, metadata.TableId, metadata.ModuleKey, MetadataSource = "ApplicationMetadataOnly", Status = "AR02StandardCrudPreview_NotApplicableToTarget", Registration = registration,
                Files = files.Select(f => new { f.TemplateId, f.RelativePath, f.OwnerDesignPageId, Sha256 = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(Encoding.UTF8.GetBytes(f.Content))) }), metadata.ReviewNotes
            }, new JsonSerializerOptions { WriteIndented = true }), ct);
            ct.ThrowIfCancellationRequested();
            Directory.Move(pending, run);
            return result;
        }
        catch
        {
            if (Directory.Exists(pending)) Directory.Delete(pending, true);
            throw;
        }
    }
}
