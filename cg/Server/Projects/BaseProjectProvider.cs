using System.Text.Json;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

internal static class BaseProjectProvider
{
    internal const string Contract = "SmartOffice-BaseProject-v1";
    internal const string ManifestHash = "00d04dcf88619a363fe9691afa0e75605cfda42a5b498cceee317eec24c3a1b8";
    internal const string ArchiveHash = "19121020e48cc5fb53fdd83c9dc7a807c08efd16a785f669137262b60e49993d";
    internal const int FileCount = 1870;
    internal const string SourceRevision = "AR03-20261204+BSYNC-V3-B01";
    internal sealed record Entry(string RelativePath, string Sha256, int SizeBytes);
    private sealed record Inventory(int Version, string BaseProjectContract, string SourceArchiveSha256, string BaseProjectVersion, string SourceRevision, int FileCount, Entry[] Files);
    // Visual Studio runs from Server; published output carries its own BaseProject payload.
    internal static string SourceRoot(string contentRoot)
    {
        var root = Path.GetFullPath(contentRoot);
        if (File.Exists(Path.Combine(root, "CodeGenerator.Api.csproj")))
            return Path.GetFullPath(Path.Combine(root, "..", "BaseProject"));
        return Path.Combine(root, "BaseProject");
    }
    internal static Entry[] Verify(string contentRoot, CancellationToken ct)
    {
        var source = SourceRoot(contentRoot);
        var manifestPath = Path.Combine(source, "base-project-manifest.json");
        WorkspacePathValidator.CheckAncestors(manifestPath);
        var bytes = File.ReadAllBytes(manifestPath);
        if (WorkspaceSourceReader.Hash(bytes) != ManifestHash) throw Changed("manifest");
        var inventory = JsonSerializer.Deserialize<Inventory>(bytes, WorkspaceStore.Json);
        if (inventory is null || inventory.Version != 1 || inventory.BaseProjectContract != Contract || inventory.SourceArchiveSha256 != ArchiveHash || inventory.BaseProjectVersion != "AR03" ||
            inventory.SourceRevision != SourceRevision || inventory.FileCount != FileCount || inventory.Files.Length != FileCount || inventory.Files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != FileCount)
            throw Changed("inventory");
        foreach (var file in inventory.Files)
        {
            ct.ThrowIfCancellationRequested();
            ArtifactFilePolicy.Validate(file.RelativePath);
            if (file.SizeBytes is < 0 or > WorkspaceSourceReader.MaximumFileBytes || !WorkspaceManifestStore.ValidHash(file.Sha256)) throw Changed(file.RelativePath);
            var path = WorkspacePathValidator.ResolveCandidate(source, file.RelativePath);
            bytes = File.ReadAllBytes(path);
            if (bytes.Length != file.SizeBytes || WorkspaceSourceReader.Hash(bytes) != file.Sha256) throw Changed(file.RelativePath);
        }
        return inventory.Files;
    }
    private static WorkspaceException Changed(string path) => new("BASE_PROJECT_CHANGED", "BaseProject trusted source differs: " + path);
}
