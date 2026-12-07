using System.Text.Json;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

internal static class BaseProjectProvider
{
    internal const string Contract = "SmartOffice-BaseProject-v1";
    internal const string ManifestHash = "e394290acc480d7a38e7cc67148af46ed9ab2b7bee4ff726701c87ccb409ae93";
    internal const string ArchiveHash = "21e028a0c9c992ac86e55ec02f845a76ba34e4507e3163393352a3ef3281f276";
    internal const int FileCount = 1870;
    internal const string SourceRevision = "AR03-20261204-RuntimeMerged";
    internal sealed record Entry(string RelativePath, string Sha256, int SizeBytes, int[]? CrlfLineNumbers = null);
    private sealed record Inventory(int Version, string BaseProjectContract, string SourceArchiveSha256, string BaseProjectVersion, string SourceRevision, int FileCount, Entry[] Files);
    // Visual Studio runs from Server; published output carries its own BaseProject payload.
    internal static string SourceRoot(string contentRoot)
    {
        var root = Path.GetFullPath(contentRoot);
        if (File.Exists(Path.Combine(root, "CodeGenerator.Api.csproj")))
            return Path.GetFullPath(Path.Combine(root, "..", "BaseProject"));
        return Path.Combine(root, "BaseProject");
    }
    internal static Entry[] ReadInventory(string contentRoot)
    {
        var source = SourceRoot(contentRoot);
        var manifestPath = Path.Combine(source, "base-project-manifest.json");
        WorkspacePathValidator.CheckAncestors(manifestPath);
        var bytes = NormalizeLf(ReadBounded(manifestPath));
        if (WorkspaceSourceReader.Hash(bytes) != ManifestHash) throw Changed("manifest");
        var inventory = JsonSerializer.Deserialize<Inventory>(bytes, WorkspaceStore.Json);
        if (inventory is null || inventory.Version != 2 || inventory.BaseProjectContract != Contract || inventory.SourceArchiveSha256 != ArchiveHash || inventory.BaseProjectVersion != "AR03" ||
            inventory.SourceRevision != SourceRevision || inventory.FileCount != FileCount || inventory.Files.Length != FileCount || inventory.Files.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != FileCount)
            throw Changed("inventory");
        foreach (var file in inventory.Files)
        {
            ArtifactFilePolicy.Validate(file.RelativePath);
            if (file.SizeBytes is < 0 or > WorkspaceSourceReader.MaximumFileBytes || !WorkspaceManifestStore.ValidHash(file.Sha256)) throw Changed(file.RelativePath);

        }
        return inventory.Files;
    }
    internal static Entry[] Verify(string contentRoot, CancellationToken ct)
    {
        var entries = ReadInventory(contentRoot);
        var source = SourceRoot(contentRoot);
        foreach (var entry in entries)
        {
            ct.ThrowIfCancellationRequested();
            ReadVerifiedFile(source, entry);
        }
        return entries;
    }

    internal sealed record VerifiedFile(Entry Entry, byte[] Bytes);

    // Read each trusted source once; preserve exact reviewed EOL bytes. The snapshot is
    // operation-local and never treated as authorization for a later Apply request.
    internal static VerifiedFile[] ReadVerifiedSnapshot(string contentRoot, WorkspaceCapacityLimits limits, CancellationToken ct)
    {
        var entries = ReadInventory(contentRoot);
        var bytes = entries.Sum(entry => (long)entry.SizeBytes);
        limits.Validate(entries.Length, bytes, artifacts: true);
        limits.Validate(entries.Length + 2, bytes);
        var source = SourceRoot(contentRoot);
        var verified = new VerifiedFile[entries.Length];
        for (var i = 0; i < entries.Length; i++)
        {
            ct.ThrowIfCancellationRequested();
            verified[i] = new(entries[i], ReadVerifiedFile(source, entries[i]));
        }
        return verified;
    }

    internal static byte[] ReadVerifiedFile(string source, Entry entry) =>
        VerifyBytes(entry, ReadBounded(WorkspacePathValidator.ResolveCandidate(source, entry.RelativePath)));

    // Restore the reviewed byte representation, including original CRLF positions in mixed files.
    // The pinned manifest authenticates those positions, the exact size and the original SHA-256.
    internal static byte[] VerifyBytes(Entry entry, byte[] bytes)
    {
        bool Matches(byte[] candidate) => candidate.Length == entry.SizeBytes && WorkspaceSourceReader.Hash(candidate) == entry.Sha256;
        if (Matches(bytes)) return bytes;
        if (ArtifactFilePolicy.Kind(entry.RelativePath) == ArtifactContentKind.Binary) throw Changed(entry.RelativePath);
        var lf = NormalizeLf(bytes);
        var positions = entry.CrlfLineNumbers;
        if (positions is null || positions.Length == 0)
        {
            if (Matches(lf)) return lf;
            throw Changed(entry.RelativePath);
        }
        using var restored = new MemoryStream();
        int line = 0, next = 0;
        foreach (var value in lf)
        {
            if (value == (byte)'\n')
            {
                if (next < positions.Length && positions[next] == line) { restored.WriteByte((byte)'\r'); next++; }
                line++;
            }
            restored.WriteByte(value);
        }
        var original = restored.ToArray();
        if (next != positions.Length || !Matches(original)) throw Changed(entry.RelativePath);
        return original;
    }

    // Byte-level normalization: no whitespace trimming, encoding/BOM changes, or lone-CR removal.
    internal static byte[] NormalizeLf(byte[] bytes)
    {
        using var normalized = new MemoryStream(bytes.Length);
        for (int i = 0; i < bytes.Length; i++)
        {
            if (bytes[i] == (byte)'\r' && i + 1 < bytes.Length && bytes[i + 1] == (byte)'\n') continue;
            normalized.WriteByte(bytes[i]);
        }
        return normalized.ToArray();
    }

    internal static bool SameTextContent(byte[] actual, byte[] reviewed) =>
        NormalizeLf(actual).AsSpan().SequenceEqual(NormalizeLf(reviewed));

    private static byte[] ReadBounded(string path)
    {
        using var stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (stream.Length > WorkspaceSourceReader.MaximumFileBytes) throw Changed(path);
        var bytes = new byte[checked((int)stream.Length)];
        stream.ReadExactly(bytes);
        return bytes;
    }

    private static WorkspaceException Changed(string path) => new("BASE_PROJECT_CHANGED", "BaseProject trusted source differs: " + path);
}
