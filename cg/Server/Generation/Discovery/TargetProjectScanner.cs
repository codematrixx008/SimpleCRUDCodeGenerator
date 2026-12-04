using CodeGenerator.Api.Projects;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Generation.Discovery;

public sealed record RegistryFinding(string ArtifactId, string DesiredPath, string Status, string[] Candidates, bool CanApply, string[]? BaselineConsumers = null);
public sealed record RegistryScan(string Fingerprint, IReadOnlyList<RegistryFinding> Findings, string? DiscoveryNotice = null, IReadOnlyList<CSharpSourceInventory>? CSharpSources = null);
public sealed record AstExport(string Name, string Kind, string? LocalName = null);
public sealed record AstImport(string Specifier, string Kind, string? Resolved);
public sealed record AstSource(string Path, string Hash, AstExport[] Exports, AstImport[] Imports, int ParseErrors);
public sealed record AstInventory(AstSource[] Items);
public sealed record PreviousArtifact(string ArtifactId, string RelativePath, string OriginalRelativePath, string Ownership, string ContentHash);
public sealed record PreviousGenerationManifest(string BaselineHash, PreviousArtifact[] Artifacts);
public sealed record RegistryApplyRequest(string ExpectedFingerprint, string[] ArtifactIds);

// Only a configured local workspace is read. A browser cannot choose a filesystem path.
// Exact-content moves are eligible for explicit Apply; AST-based modified moves are review-only.
public sealed class TargetProjectScanner(GenerationPlanner planner, BaselineSourceReader baseline, IConfiguration configuration)
{
    private readonly object _gate = new();
    private static readonly HashSet<string> Ignored = new(StringComparer.OrdinalIgnoreCase) { "node_modules", ".git", "bin", "obj", "dist", "build", ".vs", ".codegen" };
    public RegistryScan Scan(CancellationToken ct)
    {
        lock (_gate) return ScanCore(ct);
    }
    public RegistryScan Scan(WorkspaceContext workspace, CancellationToken ct)
    {
        lock (_gate) return ScanCore(ct, workspace);
    }
    private RegistryScan ScanCore(CancellationToken ct, WorkspaceContext? workspace = null)
    {
        var configured = workspace?.RootPath ?? configuration["Generation:TargetWorkspace"];
        if (string.IsNullOrWhiteSpace(configured) || !Path.IsPathFullyQualified(configured))
            throw new GenerationException("SCAN_WORKSPACE", "Configure Generation:TargetWorkspace with a separate absolute target project directory.");
        var root = new DirectoryInfo(Path.GetFullPath(configured));
        if (!root.Exists || !Directory.Exists(Path.Combine(root.FullName, "client", "src")))
            throw new GenerationException("SCAN_WORKSPACE", "Configured workspace is not a target application root.");
        for (DirectoryInfo? parent = root; parent is not null; parent = parent.Parent)
            if ((parent.Attributes & FileAttributes.ReparsePoint) != 0) throw new GenerationException("SCAN_LINK", "Workspace symlinks are not allowed.");
        var client = new DirectoryInfo(Path.Combine(root.FullName, "client"));
        if ((client.Attributes & FileAttributes.ReparsePoint) != 0) throw new GenerationException("SCAN_LINK", "Client directory symlinks are not allowed.");
        var files = new Dictionary<string, string>(StringComparer.Ordinal);
        var csharp = new List<CSharpSourceInventory>();
        var modulePrefixes = planner.RegisteredTargets.Select(t => $"server/ptsOffice.Api/Modules/{t.ServerModuleNamespace}/").ToArray();
        var count = 0;
        long bytes = 0;
        void Walk(DirectoryInfo dir)
        {
            foreach (var info in dir.EnumerateFileSystemInfos().OrderBy(f => f.Name, StringComparer.Ordinal))
            {
                ct.ThrowIfCancellationRequested();
                if (++count > 50_000) throw new GenerationException("SCAN_LIMIT", "Workspace inventory exceeds the allowed size.");
                if ((info.Attributes & FileAttributes.ReparsePoint) != 0) continue;
                if (info is DirectoryInfo child) { if (!Ignored.Contains(child.Name)) Walk(child); continue; }
                if (info is not FileInfo file || file.Extension is not (".ts" or ".tsx" or ".mjs" or ".cs") || file.Length > 2_000_000) continue;
                bytes += file.Length;
                if (bytes > 100_000_000) throw new GenerationException("SCAN_LIMIT", "Workspace source exceeds the allowed size.");
                var relative = Path.GetRelativePath(root.FullName, file.FullName).Replace('\\', '/');
                if (!relative.StartsWith("client/", StringComparison.Ordinal) && !relative.StartsWith("server/", StringComparison.Ordinal)) continue;
                var content = File.ReadAllText(file.FullName);
                var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content))).ToLowerInvariant();
                if (file.Extension == ".cs" && modulePrefixes.Any(prefix => relative.StartsWith(prefix, StringComparison.Ordinal)))
                    csharp.Add(CSharpSourceDiscovery.Inspect(relative, content, ct));
                files.Add(relative, hash);
            }
        }
        Walk(root);
        var plan = planner.Build([], "scanner", workspace?.Overrides);
        var ast = ReadAst(root.FullName, files, ct, out var discoveryNotice);
        var previous = ReadPreviousManifest(root.FullName, plan);
        var findings = new List<RegistryFinding>();
        foreach (var entry in plan.Artifacts.Where(p => p.Artifact.ModuleId != "shared"))
        {
            var a = entry.Artifact;
            var original = baseline.Read(a.OriginalRelativePath);
            // Previous generated content can legitimately differ from the baseline. Use a validated manifest
            // only for discovery; it never grants permission to overwrite or remove workspace files.
            var expectedHash = previous.TryGetValue(a.ArtifactId, out var old) ? old.ContentHash : original.Hash;
            var matches = files.Where(f => f.Value == expectedHash).Select(f => f.Key).OrderBy(x => x, StringComparer.Ordinal).ToArray();
            var exists = files.TryGetValue(a.RelativePath, out var hash);
            var status = exists ? hash == expectedHash ? matches.Length > 1 ? "Duplicate" : "Present" : "Modified" : matches.Length switch { 0 => "Missing", 1 => "Moved", _ => "Ambiguous" };
            if (!exists && matches.Length == 0 && a.CanGenerate && ast is not null)
            {
                // Stable expected exports identify candidates, never authorize automatic source replacement.
                var expected = plan.Symbols.Where(s => s.ArtifactId == a.ArtifactId).ToArray();
                if (expected.Length > 0)
                {
                    matches = ast.Items.Where(f => f.ParseErrors == 0 && f.Path.StartsWith("client/src/", StringComparison.Ordinal) &&
                        Path.GetExtension(f.Path) == Path.GetExtension(a.RelativePath) && expected.All(s => f.Exports.Any(e => s.DefaultExport ? e.Name == "default" && e.LocalName == s.ExportedName : e.Name == s.ExportedName)))
                        .Select(f => f.Path).OrderBy(x => x, StringComparer.Ordinal).ToArray();
                    status = matches.Length switch { 0 => "Missing", 1 => "ModifiedMoveReview", _ => "Ambiguous" };
                }
            }
            var canApply = status == "Moved" && a.CanGenerate && matches[0].StartsWith("client/src/", StringComparison.Ordinal) && Path.GetExtension(matches[0]) == Path.GetExtension(a.RelativePath);
            findings.Add(new(a.ArtifactId, a.RelativePath, status, matches, canApply, entry.BaselineConsumers?.ToArray()));
        }
        return new(GenerationPlanner.Fingerprint(new { plan.Fingerprint, findings, Previous = previous.OrderBy(x => x.Key, StringComparer.Ordinal), Files = files.OrderBy(x => x.Key, StringComparer.Ordinal) }), findings, discoveryNotice, csharp.OrderBy(f => f.Path, StringComparer.Ordinal).ToArray());
    }
    private static Dictionary<string, PreviousArtifact> ReadPreviousManifest(string root, ProjectPlan plan)
    {
        var live = Path.Combine(root, ".codegen", "manifest.json");
        if (File.Exists(live))
        {
            WorkspacePathValidator.CheckAncestors(live);
            if (new FileInfo(live).Length > 2_000_000) throw new GenerationException("SCAN_MANIFEST", "Manifest exceeds size limit.");
            try
            {
                var current = JsonSerializer.Deserialize<WorkspaceManifest>(File.ReadAllBytes(live), new JsonSerializerOptions(JsonSerializerDefaults.Web));
                if (current?.Artifacts is null || current.Version is not (1 or 2)) throw new GenerationException("SCAN_MANIFEST", "Invalid live manifest.");
                var entries = new Dictionary<string, PreviousArtifact>(StringComparer.Ordinal);
                foreach (var (id, artifact) in current.Artifacts)
                {
                    var knownArtifact = plan.Artifacts.SingleOrDefault(a => a.Artifact.ArtifactId == id);
                    if (knownArtifact is null || artifact.ArtifactId != id || artifact.Ownership != "Generated" || !WorkspaceManifestStore.ValidHash(artifact.GeneratedHash))
                        throw new GenerationException("SCAN_MANIFEST", "Unknown live artifact identity.");
                    ArtifactRegistry.ValidatePath(artifact.RelativePath);
                    entries.Add(id, new(id, artifact.RelativePath, knownArtifact.Artifact.OriginalRelativePath, "Generated", artifact.GeneratedHash));
                }
                return entries;
            }
            catch (JsonException) { throw new GenerationException("SCAN_MANIFEST", "Corrupt live manifest."); }
        }
        var path = Path.Combine(root, "generation-manifest.json");
        if (!File.Exists(path)) return new(StringComparer.Ordinal);
        var info = new FileInfo(path);
        if ((info.Attributes & FileAttributes.ReparsePoint) != 0 || info.Length > 2_000_000)
            throw new GenerationException("SCAN_MANIFEST", "Invalid previous generation manifest location or size.");
        PreviousGenerationManifest? manifest;
        try { manifest = JsonSerializer.Deserialize<PreviousGenerationManifest>(File.ReadAllText(path), new JsonSerializerOptions(JsonSerializerDefaults.Web)); }
        catch (JsonException) { throw new GenerationException("SCAN_MANIFEST", "Previous generation manifest is not valid JSON."); }
        if (manifest?.Artifacts is null || !BaselineSourceReader.IsReviewedManifestHash(manifest.BaselineHash))
            throw new GenerationException("SCAN_MANIFEST", "Previous manifest is not from the reviewed baseline.");
        var known = plan.Artifacts.ToDictionary(a => a.Artifact.ArtifactId, StringComparer.Ordinal);
        var result = new Dictionary<string, PreviousArtifact>(StringComparer.Ordinal);
        var paths = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in manifest.Artifacts)
        {
            if (item is null || item.ArtifactId is null || !known.TryGetValue(item.ArtifactId, out var artifact) ||
                !artifact.Artifact.CanGenerate || item.Ownership != "Generated" || item.OriginalRelativePath != artifact.Artifact.OriginalRelativePath ||
                item.ContentHash is null || !System.Text.RegularExpressions.Regex.IsMatch(item.ContentHash, "^[a-f0-9]{64}$"))
                throw new GenerationException("SCAN_MANIFEST", "Unrecognized previous generated artifact identity or hash.");
            ArtifactRegistry.ValidatePath(item.RelativePath);
            if (!item.RelativePath.StartsWith("client/src/", StringComparison.Ordinal) || Path.GetExtension(item.RelativePath) != Path.GetExtension(item.OriginalRelativePath) ||
                !paths.Add(item.RelativePath) || !result.TryAdd(item.ArtifactId, item))
                throw new GenerationException("SCAN_MANIFEST", "Previous manifest has a conflicting artifact path or identity.");
        }
        return result;
    }

    private AstInventory? ReadAst(string root, Dictionary<string, string> files, CancellationToken ct, out string? notice)
    {
        notice = null;
        var script = planner.InventoryScript;
        if (!File.Exists(script)) { notice = "AST inventory script unavailable; exact-content discovery only."; return null; }
        using var process = new System.Diagnostics.Process
        {
            StartInfo = new System.Diagnostics.ProcessStartInfo
            {
                FileName = "node",
                UseShellExecute = false,
                RedirectStandardOutput = true,
                RedirectStandardError = true,
                CreateNoWindow = true
            }
        };
        process.StartInfo.ArgumentList.Add(script);
        process.StartInfo.ArgumentList.Add(root);
        process.StartInfo.ArgumentList.Add("--inventory");
        // Run only the trusted generator-owned script; do not execute target project configuration or source.
        try { process.Start(); }
        catch (System.ComponentModel.Win32Exception) { notice = "Node unavailable; exact-content discovery only."; return null; }
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(ct);
        timeout.CancelAfter(TimeSpan.FromSeconds(35));
        try
        {
            var read = process.StandardOutput.ReadToEndAsync(timeout.Token);
            var errors = process.StandardError.ReadToEndAsync(timeout.Token);
            process.WaitForExitAsync(timeout.Token).GetAwaiter().GetResult();
            var json = read.GetAwaiter().GetResult();
            _ = errors.GetAwaiter().GetResult();
            if (process.ExitCode != 0 || json.Length > 40_000_000) { notice = "AST discovery unavailable (check Node and TypeScript installation); exact-content discovery only."; return null; }
            var inventory = JsonSerializer.Deserialize<AstInventory>(json, new JsonSerializerOptions(JsonSerializerDefaults.Web));
            if (inventory?.Items is null) throw new GenerationException("SCAN_AST", "Invalid AST inventory response.");
            var expectedFiles = files.Where(f => f.Key.StartsWith("client/", StringComparison.Ordinal) && (Path.GetExtension(f.Key) is ".ts" or ".tsx" or ".mjs")).Select(f => f.Key).ToHashSet(StringComparer.Ordinal);
            if (!expectedFiles.SetEquals(inventory.Items.Select(f => f.Path)) || inventory.Items.Any(f => !files.TryGetValue(f.Path, out var hash) || f.Hash != hash))
                throw new GenerationException("STALE_PLAN", "Workspace changed during inventory. Refresh again.");
            return inventory;
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { notice = "AST discovery timed out; exact-content discovery only."; return null; }
        finally { if (!process.HasExited) process.Kill(entireProcessTree: true); }
    }

    public RegistryScan Apply(RegistryApplyRequest request, CancellationToken ct)
    {
        lock (_gate)
        {
            if (!configuration.GetValue<bool>("Generation:EnableRegistryWrites"))
                throw new GenerationException("REGISTRY_READ_ONLY", "Enable local registry writes explicitly in configuration.");
            var scan = ScanCore(ct);
            if (scan.Fingerprint != request.ExpectedFingerprint) throw new GenerationException("STALE_PLAN", "Workspace or registry changed. Scan again.");
            if (request.ArtifactIds is null || request.ArtifactIds.Length == 0 || request.ArtifactIds.Distinct().Count() != request.ArtifactIds.Length)
                throw new GenerationException("INVALID_REQUEST", "Select unique reviewed moves.");
            var overrides = planner.ReadOverrides();
            foreach (var id in request.ArtifactIds)
            {
                var finding = scan.Findings.SingleOrDefault(f => f.ArtifactId == id);
                if (finding is null || !finding.CanApply) throw new GenerationException("REGISTRY_CONFLICT", $"Move {id} is not safe to apply.");
                ArtifactRegistry.ValidatePath(finding.Candidates.Single());
                overrides.Artifacts[id] = finding.Candidates.Single();
            }
            var reviewed = planner.Build([], "scanner", overrides);
            baseline.ValidateDestinations(reviewed.Artifacts.Where(a => a.Artifact.CanGenerate).Select(a => a.Artifact));
            var path = planner.OverrideFile;
            var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
            try
            {
                File.WriteAllText(temp, JsonSerializer.Serialize(overrides, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));
                File.Move(temp, path, true);
            }
            finally { if (File.Exists(temp)) File.Delete(temp); }
            return ScanCore(ct);
        }
    }
}
