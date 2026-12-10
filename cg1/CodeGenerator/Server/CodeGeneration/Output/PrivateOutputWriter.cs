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
public sealed class PrivateOutputWriter(string serverRoot)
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
        var pending = Path.Combine(root, ".pending-" + run);
        var target = Path.Combine(root, run);
        var result = new CoreGenerationResult(pageId, revision, moduleKey, "GeneratedOutput/" + run, files.Count,
            artifacts.ToArray(), reviewNotes, reviewCodes, "Source emission only; C# syntax checked; target build, TypeScript typecheck and runtime acceptance required.", designPageIds is null ? "Page" : "Project", designPageIds);
        try
        {
            Directory.CreateDirectory(pending);
            foreach (var file in files)
            {
                ct.ThrowIfCancellationRequested();
                var path = Path.Combine(pending, file.RelativePath.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                await using var stream = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, true);
                await stream.WriteAsync(Encoding.UTF8.GetBytes(file.Content), ct);
            }
            await File.WriteAllTextAsync(Path.Combine(pending, "generation-manifest.json"), JsonSerializer.Serialize(result,
                new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }), new UTF8Encoding(false), ct);
            ct.ThrowIfCancellationRequested();
            Directory.Move(pending, target); // same parent, complete run becomes visible together
            return result;
        }
        catch
        {
            try { if (Directory.Exists(pending)) Directory.Delete(pending, true); } catch (IOException) { } catch (UnauthorizedAccessException) { }
            throw;
        }
    }
}
