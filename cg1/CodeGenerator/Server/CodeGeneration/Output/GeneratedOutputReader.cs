using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.CodeGeneration.Contracts;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Private completed runs only. No dependency on SQL, target workspaces or static file serving.
public sealed class GeneratedOutputReader(string serverRoot)
{
    private readonly GeneratedOutputPathPolicy paths = new(serverRoot);
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private static readonly UTF8Encoding StrictUtf8 = new(false, true);
    private const int MaximumManifestBytes = 16_000_000;

    public async Task<GenerationRunInfo?> LatestAsync(int pageId, CancellationToken ct)
    {
        if (pageId < 0) throw new ArgumentException("Select a saved Page.");
        if (!Directory.Exists(paths.Root)) return null;
        GeneratedOutputPathPolicy.RequireDirectory(paths.Root);
        // The writer atomically publishes runs. Ignore incomplete .pending directories.
        // Order by the writer's UTC timestamp, using manifest modification time for same-second runs.
        var candidates = Directory.EnumerateDirectories(paths.Root)
            .Select(p => Path.GetFileName(p)!).Where(GeneratedOutputPathPolicy.IsRunId)
            .OrderByDescending(id => id.Split('-')[1] + id.Split('-')[2], StringComparer.Ordinal)
            .ThenByDescending(id => id, StringComparer.Ordinal).ToArray();
        GenerationRunInfo? latest = null;
        DateTime latestTime = DateTime.MinValue;
        string? latestStamp = null;
        foreach (var id in candidates)
        {
            ct.ThrowIfCancellationRequested();
            var stamp = id.Split('-')[1] + id.Split('-')[2];
            if (latestStamp is not null && stamp != latestStamp) break;
            try
            {
                var (run, _) = await ReadManifestAsync(id, ct);
                if (run.PageId != pageId || (pageId == 0 && run.Scope != "Project")) continue;
                var time = File.GetLastWriteTimeUtc(paths.FilePath(id, GeneratedOutputPathPolicy.Manifest));
                if (latest is null || time > latestTime) { latest = run; latestTime = time; latestStamp = stamp; }
            }
            catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException or ArgumentException or InvalidDataException)
            { /* Incomplete/corrupt/unreadable manifests are not successful runs. */ }
        }
        return latest;
    }

    public async Task<GeneratedFileNode[]> TreeAsync(string runId, CancellationToken ct)
    {
        var (run, manifest) = await ReadManifestAsync(runId, ct);
        var root = new TreeBuilder("GeneratedOutput", "", true, null);
        foreach (var entry in run.Artifacts)
        {
            ct.ThrowIfCancellationRequested();
            root.Add(entry.RelativePath, entry.Bytes);
        }
        root.Add(GeneratedOutputPathPolicy.Manifest, manifest.Length);
        return root.Freeze().Children;
    }

    public async Task<GeneratedFileContent> FileAsync(string runId, string relativePath, CancellationToken ct)
    {
        GeneratedOutputPathPolicy.ValidateFile(relativePath);
        var (run, manifest) = await ReadManifestAsync(runId, ct);
        byte[] bytes;
        if (relativePath == GeneratedOutputPathPolicy.Manifest) bytes = manifest;
        else
        {
            // Require exact manifest membership, not a case-folded or arbitrary filesystem path.
            var artifact = run.Artifacts.SingleOrDefault(a => a.RelativePath == relativePath)
                ?? throw new FileNotFoundException("File is not in the generated manifest.");
            bytes = await ReadBoundedAsync(paths.FilePath(runId, relativePath), PrivateOutputWriter.MaximumFileBytes, ct);
            if (bytes.Length != artifact.Bytes || !Convert.ToHexString(SHA256.HashData(bytes)).Equals(artifact.Sha256, StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("Generated file differs from its manifest. Generate again.");
        }
        string content;
        try { content = StrictUtf8.GetString(bytes); }
        catch (DecoderFallbackException) { throw new InvalidDataException("Generated source is not valid UTF-8."); }
        return new(relativePath, content, Path.GetExtension(relativePath) switch
        { ".cs" => "csharp", ".ts" => "typescript", ".tsx" => "tsx", ".json" => "json", ".sql" => "sql", _ => "text" }, bytes.Length);
    }

    private async Task<(GenerationRunInfo Run, byte[] Bytes)> ReadManifestAsync(string runId, CancellationToken ct)
    {
        var file = paths.FilePath(runId, GeneratedOutputPathPolicy.Manifest);
        var bytes = await ReadBoundedAsync(file, MaximumManifestBytes, ct);
        var run = JsonSerializer.Deserialize<GenerationRunInfo>(bytes, JsonOptions);
        if (run is null || (run.Scope == "Project" ? run.PageId != 0 || run.ModuleKey != "project" || run.DesignPageIds is not { Length: > 0 } || run.DesignPageIds.Any(id => id <= 0) || run.DesignPageIds.Distinct().Count() != run.DesignPageIds.Length : run.Scope is not (null or "Page") || run.PageId <= 0) || string.IsNullOrWhiteSpace(run.Revision) || string.IsNullOrEmpty(run.ModuleKey) ||
            run.OutputDirectory != "GeneratedOutput/" + runId || !runId.StartsWith(run.ModuleKey + "-", StringComparison.Ordinal) ||
            run.Artifacts is null || run.Artifacts.Length == 0 || run.Artifacts.Length > PrivateOutputWriter.MaximumArtifacts ||
            run.GeneratedFileCount != run.Artifacts.Length || run.ReviewNotes is null || run.ReviewCodes is null || run.ValidationStatus is null)
            throw new InvalidDataException("Invalid completed generation manifest.");
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        long total = 0;
        foreach (var artifact in run.Artifacts)
        {
            ct.ThrowIfCancellationRequested();
            if (artifact is null || string.IsNullOrEmpty(artifact.TemplateId) || string.IsNullOrEmpty(artifact.RelativePath) ||
                artifact.RelativePath == GeneratedOutputPathPolicy.Manifest || artifact.Sha256 is null || !Regex.IsMatch(artifact.Sha256, @"\A[0-9a-fA-F]{64}\z") ||
                artifact.Bytes <= 0 || artifact.Bytes > PrivateOutputWriter.MaximumFileBytes || (total += artifact.Bytes) > PrivateOutputWriter.MaximumPlanBytes || !seen.Add(artifact.RelativePath))
                throw new InvalidDataException("Invalid generated artifact manifest.");
            try { PrivateOutputWriter.ValidateRelativePath(artifact.RelativePath); }
            catch (InvalidOperationException) { throw new InvalidDataException("Invalid generated artifact path in manifest."); }
            // Verify presence and path safety. Full byte/hash verification is on demand at file open.
            var artifactPath = paths.FilePath(runId, artifact.RelativePath);
            if (new FileInfo(artifactPath).Length != artifact.Bytes) throw new InvalidDataException("Generated file size differs from its manifest.");
        }
        return (run, bytes);
    }

    private static async Task<byte[]> ReadBoundedAsync(string path, int limit, CancellationToken ct)
    {
        await using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, FileOptions.Asynchronous | FileOptions.SequentialScan);
        if (stream.Length > limit || stream.Length <= 0) throw new InvalidDataException("Generated file size is outside the preview limit.");
        var bytes = new byte[checked((int)stream.Length)];
        await stream.ReadExactlyAsync(bytes, ct);
        if (stream.ReadByte() != -1) throw new InvalidDataException("Generated file changed during preview.");
        return bytes;
    }

    private sealed class TreeBuilder(string name, string relativePath, bool directory, int? bytes)
    {
        private readonly Dictionary<string, TreeBuilder> children = new(StringComparer.Ordinal);
        public void Add(string path, int size)
        {
            var current = this;
            var segments = path.Split('/');
            for (var i = 0; i < segments.Length; i++)
            {
                var segment = segments[i]; var isDirectory = i < segments.Length - 1;
                if (!current.children.TryGetValue(segment, out var next))
                {
                    next = new TreeBuilder(segment, string.Join("/", segments.Take(i + 1)), isDirectory, isDirectory ? null : size);
                    current.children.Add(segment, next);
                }
                current = next;
            }
        }
        public GeneratedFileNode Freeze() => new(name, relativePath, directory, bytes,
            children.Values.Select(c => c.Freeze()).OrderByDescending(c => c.IsDirectory).ThenBy(c => c.Name, StringComparer.OrdinalIgnoreCase).ToArray());
    }
}
