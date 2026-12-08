using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;

namespace CodeGenerator.Api.Projects;

/// <summary>Owner-approved fresh source definitions, never an automatic database upgrade.</summary>
internal static class Ac01DesignerComposition
{
    internal const string ManifestHash = "fa2bc5c38c2435948d4c3355924e0f6afa649d5d9bd6945e7c3942dc14b13f71";
    private sealed record Entry(string RelativePath, string Sha256, int SizeBytes);
    private sealed record Inventory(int Version, string TargetContract, string ReferenceSha256, Entry[] Files);

    internal static ProjectGenerationResult Compose(ProjectGenerationResult original, string contentRoot, CancellationToken ct)
    {
        var root = Path.Combine(contentRoot, "Templates/SmartOffice/Composition/AC01-Designer");
        var path = WorkspacePathValidator.ResolveCandidate(root, "manifest.json");
        WorkspacePathValidator.CheckAncestors(path);
        HistoricalResourceGuard.RequireFile(path, "AC01 Designer composition");
        var bytes = File.ReadAllBytes(path);
        if (WorkspaceSourceReader.Hash(bytes) != ManifestHash) throw Changed("manifest");
        var manifest = JsonSerializer.Deserialize<Inventory>(bytes, WorkspaceStore.Json);
        if (manifest is null || manifest.Version != 1 || manifest.TargetContract != Ac01Baseline.Contract ||
            manifest.ReferenceSha256 != Ac01Baseline.ReferenceHash || manifest.Files.Length != 10 ||
            manifest.Files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 10) throw Changed("inventory");
        var planned = original.Plan.Artifacts.ToDictionary(a => a.Artifact.RelativePath, StringComparer.Ordinal);
        var output = original.Artifacts.ToDictionary(a => a.RelativePath, StringComparer.Ordinal);
        foreach (var file in manifest.Files)
        {
            ct.ThrowIfCancellationRequested();
            ArtifactFilePolicy.Validate(file.RelativePath);
            path = WorkspacePathValidator.ResolveCandidate(Path.Combine(root, "files"), file.RelativePath);
            WorkspacePathValidator.CheckAncestors(path);
            HistoricalResourceGuard.RequireFile(path, "AC01 Designer composition file: " + file.RelativePath);
            bytes = File.ReadAllBytes(path);
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256) throw Changed(file.RelativePath);
            var descriptor = new ArtifactDescriptor("skeleton." + GenerationPlanner.Fingerprint(file.RelativePath), "infrastructure", "Skeleton",
                file.RelativePath, file.RelativePath, null, true, BaselineBacked: false);
            planned[file.RelativePath] = new(descriptor, "Generate", [], []);
            output[file.RelativePath] = new RenderedArtifact("Skeleton", file.RelativePath, new UTF8Encoding(false, true).GetString(bytes).TrimStart('\uFEFF'),
                Ac01Baseline.Contract, file.Sha256, 0, null, null, "ac01-designer-fresh", []) { ExactCopyBytes = bytes };
        }
        return new(original.Plan with {
            Fingerprint = GenerationPlanner.Fingerprint(new { Base = original.Plan.Fingerprint, ManifestHash }),
            Artifacts = planned.Values.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).ToArray(),
            Diagnostics = original.Plan.Diagnostics.Where(d => d.Code != "AC01_DESIGNER_SCHEMA_REQUIRED")
                .Append(new GenerationDiagnostic("AC01_DESIGNER_FRESH_SCHEMA", "info", "Approved canonical Designer fresh-schema source included. No SQL is executed.")).ToArray()
        }, output.Values.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray());
    }

    internal static byte[] ReadAcceptedFile(string contentRoot, string relative)
    {
        var root = Path.Combine(contentRoot, "Templates/SmartOffice/Composition/AC01-Designer");
        var manifestPath = WorkspacePathValidator.ResolveCandidate(root, "manifest.json");
        WorkspacePathValidator.CheckAncestors(manifestPath);
        HistoricalResourceGuard.RequireFile(manifestPath, "AC01 Designer composition");
        var bytes = File.ReadAllBytes(manifestPath);
        if (WorkspaceSourceReader.Hash(bytes) != ManifestHash) throw Changed("manifest");
        var manifest = JsonSerializer.Deserialize<Inventory>(bytes, WorkspaceStore.Json)!;
        var file = manifest.Files.SingleOrDefault(f => f.RelativePath == relative) ?? throw Changed(relative);
        var path = WorkspacePathValidator.ResolveCandidate(Path.Combine(root, "files"), relative);
        WorkspacePathValidator.CheckAncestors(path);
        HistoricalResourceGuard.RequireFile(path, "AC01 Designer composition file: " + relative);
        bytes = File.ReadAllBytes(path);
        if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256) throw Changed(relative);
        return bytes;
    }

    private static WorkspaceException Changed(string relative) => new("AC01_COMPOSITION_CHANGED", "Accepted Designer composition differs: " + relative);
}
