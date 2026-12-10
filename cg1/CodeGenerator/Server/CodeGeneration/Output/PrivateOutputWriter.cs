using CodeGenerator.Api.CodeGeneration.Formatting;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;

namespace CodeGenerator.Api.CodeGeneration.Output;

public sealed record OutputArtifact(string TemplateId, string RelativePath, string Sha256, int Bytes, RegisteredArtifactOwnership? Ownership);
public sealed record CoreGenerationResult(int PageId, string Revision, string ModuleKey, string OutputDirectory,
    int GeneratedFileCount, OutputArtifact[] Artifacts, string[] ReviewNotes, string[] ReviewCodes, string ValidationStatus, string Scope = "Page", int[]? DesignPageIds = null);

// Only writes to a new private directory below the API content root. Never accepts a target path.
public sealed class PrivateOutputWriter(string serverRoot, string? formatterProjectRoot = null)
{
    internal const int MaximumFileBytes = 2_000_000;
    internal const int MaximumPlanBytes = 64_000_000;
    internal const int MaximumArtifacts = 4096;
    internal static void ValidateRelativePath(string path)
    {
        if (string.IsNullOrWhiteSpace(path) || path.Length > 500 || !Regex.IsMatch(path,
            @"\A(?:client/src/modules/[A-Za-z][A-Za-z0-9]*/(?:[A-Za-z_][A-Za-z0-9_]*/)*[A-Za-z_][A-Za-z0-9_.]*\.tsx?|server/ptsOffice\.Api/Modules/[A-Za-z][A-Za-z0-9]*/(?:[A-Za-z_][A-Za-z0-9_]*/)*[A-Za-z_][A-Za-z0-9_.]*\.cs)\z", RegexOptions.CultureInvariant) ||
            path.Split('/').Any(part => part is "." or ".." || part.EndsWith('.') || Regex.IsMatch(part, @"\A(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|\z)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)))
            throw new InvalidOperationException("Unsafe generated artifact path: " + path);
    }

    public async Task<CoreGenerationResult> WriteAsync(int pageId, string revision, string moduleKey,
        IReadOnlyList<GeneratedFile> files, string[] reviewNotes, string[] reviewCodes, CancellationToken ct, int[]? designPageIds = null)
    {
        if (designPageIds is not null && (pageId != 0 || moduleKey != "project" || designPageIds.Length == 0 || designPageIds.Any(id => id <= 0) || designPageIds.Distinct().Count() != designPageIds.Length)) throw new InvalidOperationException("Invalid project generation scope.");
        if (!Regex.IsMatch(moduleKey, @"\A[A-Za-z][A-Za-z0-9]*\z") || files.Count == 0 || files.Count > MaximumArtifacts)
            throw new InvalidOperationException("Invalid module or artifact inventory.");
        // Validate paths before invoking the local formatter. Both Page and Project
        // publication enter here after the complete canonical artifact merge.
        var rawPaths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var file in files)
        {
            ValidateRelativePath(file.RelativePath);
            if (!rawPaths.Add(file.RelativePath) || string.IsNullOrWhiteSpace(file.Content))
                throw new InvalidOperationException("Duplicate or empty artifact: " + file.RelativePath);
        }
        files = await new GeneratedSourceFormatter(formatterProjectRoot ?? Path.GetFullPath(Path.Combine(serverRoot, "..")))
            .FormatAsync(files, ct);
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var artifacts = new List<OutputArtifact>();
        long total = 0;
        foreach (var file in files)
        {
            ct.ThrowIfCancellationRequested();
            ValidateRelativePath(file.RelativePath);
            if (!paths.Add(file.RelativePath) || string.IsNullOrWhiteSpace(file.Content)) throw new InvalidOperationException("Duplicate or empty artifact: " + file.RelativePath);
            var bytes = Encoding.UTF8.GetBytes(file.Content);
            if (bytes.Length > MaximumFileBytes || (total += bytes.Length) > MaximumPlanBytes) throw new InvalidOperationException("Generated source capacity exceeded.");
            if (file.RelativePath.EndsWith(".cs", StringComparison.Ordinal))
            {
                var errors = CSharpSyntaxTree.ParseText(file.Content, cancellationToken: ct).GetDiagnostics(ct).Where(d => d.Severity == DiagnosticSeverity.Error).Take(5).ToArray();
                if (errors.Length != 0) throw new InvalidOperationException("Generated C# syntax: " + file.RelativePath + ": " + string.Join("; ", errors.Select(x => x.GetMessage())));
            }
            artifacts.Add(new(file.TemplateId, file.RelativePath, Convert.ToHexString(SHA256.HashData(bytes)).ToLowerInvariant(), bytes.Length, file.RegisteredOwnership));
        }
        var root = Path.Combine(Path.GetFullPath(serverRoot), "GeneratedOutput");
        // Reject an existing redirected output root. Output directories are always newly created.
        if (Directory.Exists(root) && File.GetAttributes(root).HasFlag(FileAttributes.ReparsePoint)) throw new InvalidOperationException("GeneratedOutput must not be a linked directory.");
        Directory.CreateDirectory(root);
        if (File.GetAttributes(root).HasFlag(FileAttributes.ReparsePoint)) throw new InvalidOperationException("GeneratedOutput must not be a linked directory.");
        var run = $"{moduleKey}-{DateTime.UtcNow:yyyyMMdd-HHmmss}-{Guid.NewGuid():N}";
        var target = Path.Combine(root, run);
        var result = new CoreGenerationResult(pageId, revision, moduleKey, "GeneratedOutput/" + run, files.Count,
            artifacts.ToArray(), reviewNotes, reviewCodes, "Formatted source; C# and TypeScript/TSX syntax checked; target build, TypeScript typecheck and runtime acceptance required.", designPageIds is null ? "Page" : "Project", designPageIds);
        // A run is published only by its final manifest. Never rename a directory
        // containing generated files: Windows file watchers can hold directory handles.
        if (Directory.Exists(target) || File.Exists(target)) throw new IOException("Generated run already exists.");
        Directory.CreateDirectory(target);
        try
        {
            GeneratedOutputPathPolicy.RequireDirectory(target);
            foreach (var file in files)
            {
                ct.ThrowIfCancellationRequested();
                var path = Path.Combine(target, file.RelativePath.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true);
                await stream.WriteAsync(Encoding.UTF8.GetBytes(file.Content), ct);
            }
            // The reader already requires a valid generation-manifest.json for every API.
            // Write and close the temporary manifest before publishing it with a file-only rename.
            var manifest = Path.Combine(target, GeneratedOutputPathPolicy.Manifest);
            var temporaryManifest = manifest + ".pending";
            await using (var stream = new FileStream(temporaryManifest, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true))
            {
                var bytes = JsonSerializer.SerializeToUtf8Bytes(result,
                    new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true });
                await stream.WriteAsync(bytes, ct);
                await stream.FlushAsync(ct);
            }
            await PublishManifestAsync(temporaryManifest, manifest, ct);
            return result;
        }
        catch
        {
            try { if (Directory.Exists(target)) Directory.Delete(target, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            throw;
        }
    }
    // Retry only transient Windows access/sharing/lock failures; never overwrite a manifest.
    private static async Task PublishManifestAsync(string temporaryManifest, string manifest, CancellationToken ct)
    {
        const int maximumRetries = 4;
        for (var attempt = 0; ; attempt++)
        {
            ct.ThrowIfCancellationRequested();
            try
            {
                File.Move(temporaryManifest, manifest);
                return;
            }
            catch (Exception ex) when (OperatingSystem.IsWindows() && attempt < maximumRetries &&
                (ex is IOException or UnauthorizedAccessException) && (ex.HResult & 0xffff) is 5 or 32 or 33)
            {
                await Task.Delay(100 * (1 << attempt), ct);
            }
        }
    }
}
