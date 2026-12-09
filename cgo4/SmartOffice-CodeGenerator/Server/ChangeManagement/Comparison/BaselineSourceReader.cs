using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Services;

namespace CodeGenerator.Api.Output.Diff;

public sealed class BaselineSourceReader
{
    public const string ExpectedHash = "f4774e559e5e8acca5a670754e8b3d5e3d7b7bda8fb30fdcba3ee14261721ee3";
    public const string ArchiveName = "SmartOffice_Latest_20261130.zip";
    public const string HistoricalHash = "711689d4869fb2ecc8b2b0b1250f4205ac442920d84bfcb71228215586a6b32c";
    public const string PreviousReviewedHash = "64a998faf8c07fcd2b40e57b7d5e2688f39fee1a314b913a424062b8085aad8f";
    public static bool IsReviewedManifestHash(string? hash) => hash == ExpectedHash || hash == PreviousReviewedHash || hash == HistoricalHash;
    private readonly string _archive;
    public BaselineSourceReader(IHostEnvironment environment, IConfiguration configuration) : this(
        configuration["Generation:BaselineArchive"] is { Length: > 0 } configured ? Path.GetFullPath(configured, environment.ContentRootPath) :
        Path.GetFullPath(Path.Combine(environment.ContentRootPath, "..", "baseline", ArchiveName))) { }
    public BaselineSourceReader(string archive) { _archive = archive; }
    public void ValidateDestinations(IEnumerable<CodeGenerator.Api.Generation.Registry.ArtifactDescriptor> artifacts)
    {
        if (!File.Exists(_archive)) throw new GenerationException("BASELINE_MISSING", "Original target archive is missing. Restore the reviewed archive using docs/ARCHIVED_CAPABILITIES_INDEX.md.");
        using var stream = File.OpenRead(_archive);
        if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(ExpectedHash, StringComparison.OrdinalIgnoreCase))
            throw new GenerationException("BASELINE_CHANGED", "Original target archive differs from the reviewed contract.");
        stream.Position = 0;
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        const string prefix = "BTS_Office_Employee/";
        var files = zip.Entries.Where(e => e.FullName.StartsWith(prefix, StringComparison.Ordinal) && !e.FullName.EndsWith('/'))
            .Select(e => e.FullName[prefix.Length..]).ToHashSet(StringComparer.OrdinalIgnoreCase);
        foreach (var artifact in artifacts)
        {
            if (!files.Contains(artifact.OriginalRelativePath)) throw new GenerationException("BASELINE_FILE", $"Missing reviewed file {artifact.OriginalRelativePath}.");
            if (artifact.RelativePath != artifact.OriginalRelativePath && files.Any(p =>
                p.Equals(artifact.RelativePath, StringComparison.OrdinalIgnoreCase) || p.StartsWith(artifact.RelativePath + "/", StringComparison.OrdinalIgnoreCase) ||
                artifact.RelativePath.StartsWith(p + "/", StringComparison.OrdinalIgnoreCase)))
                throw new GenerationException("OUTPUT_CONFLICT", $"Relocation conflicts with an existing target path: {artifact.RelativePath}.");
        }
    }
    public void CopyArchiveEntries(Action<string, Stream> copy)
    {
        if (!File.Exists(_archive)) throw new GenerationException("BASELINE_MISSING", "Original target archive is missing. Restore the reviewed archive using docs/ARCHIVED_CAPABILITIES_INDEX.md.");
        using var stream = File.OpenRead(_archive);
        if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(ExpectedHash, StringComparison.OrdinalIgnoreCase))
            throw new GenerationException("BASELINE_CHANGED", "Original target archive differs from the reviewed contract.");
        stream.Position = 0;
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        const string prefix = "BTS_Office_Employee/";
        long size = 0;
        foreach (var entry in zip.Entries.OrderBy(e => e.FullName, StringComparer.Ordinal))
        {
            if (!entry.FullName.StartsWith(prefix, StringComparison.Ordinal)) throw new GenerationException("ARCHIVE_PATH", "Unexpected baseline archive root.");
            if (entry.FullName.EndsWith('/')) continue;
            if ((entry.ExternalAttributes >> 16 & 0xF000) == 0xA000) throw new GenerationException("ARCHIVE_LINK", "Archive symlinks are not supported.");
            size += entry.Length;
            if (size > 250_000_000 || entry.Length > 50_000_000) throw new GenerationException("ARCHIVE_LIMIT", "Baseline archive exceeds safe size limits.");
            using var input = entry.Open();
            copy(entry.FullName[prefix.Length..], input);
        }
    }
    public const string Dec01ReferenceHash = "fcaa39ff24e58cfd5384a7c487718f9e1aabdd42332ac491c23ccac9a8ea6617";
    private const string Dec01ArchiveName = "SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip";

    /// <summary>Comparison only, for reviewed Department React, backend and physical DDL artifacts.
    /// This does not change any workspace or legacy generation contract.</summary>
    public (string Content, string Hash) ReadDec01DepartmentPreview(string relativePath)
    {
        if (!Dec01DepartmentReactReview.AllowsPath(relativePath) && !Dec01DepartmentBackendReview.AllowsPath(relativePath) &&
            relativePath != Dec01DepartmentBackendReview.TablePath)
            throw new GenerationException("BASELINE_FILE", "This Dec01 comparison path has not been reviewed.");
        return ReadDec01(relativePath);
    }

    public (string Content, string Hash) ReadDec01DepartmentIntegrationSource(string relativePath)
    {
        if (!Dec01DepartmentIntegrationReview.AllowsReferencePath(relativePath))
            throw new GenerationException("BASELINE_FILE", "This Dec01 integration source path has not been reviewed.");
        return ReadDec01(relativePath);
    }

    private (string Content, string Hash) ReadDec01(string relativePath)
    {
        var archive = Path.Combine(Path.GetDirectoryName(Path.GetFullPath(_archive))!, "dec01", Dec01ArchiveName);
        if (!File.Exists(archive)) throw new GenerationException("BASELINE_MISSING", "Dec01 Department comparison archive is missing. Restore the reviewed archive using docs/ARCHIVED_CAPABILITIES_INDEX.md.");
        using var stream = File.OpenRead(archive);
        if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(Dec01ReferenceHash, StringComparison.OrdinalIgnoreCase))
            throw new GenerationException("BASELINE_CHANGED", "Dec01 Department comparison archive differs from its reviewed hash.");
        stream.Position = 0;
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        var entry = zip.GetEntry("BTS_Office_Employee/" + relativePath)
            ?? throw new GenerationException("BASELINE_FILE", "Reviewed Dec01 Department artifact is missing.");
        if (entry.Length > 2_000_000) throw new GenerationException("BASELINE_SIZE", "Baseline file too large.");
        using var reader = new StreamReader(entry.Open(), Encoding.UTF8);
        var content = reader.ReadToEnd();
        return (content, Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content))).ToLowerInvariant());
    }

    public (string Content, string Hash) Read(string relativePath)
    {
        if (!File.Exists(_archive)) throw new GenerationException("BASELINE_MISSING", "Original target archive is missing. Restore the reviewed archive using docs/ARCHIVED_CAPABILITIES_INDEX.md or configure Generation:BaselineArchive.");
        using var stream = File.OpenRead(_archive);
        if (!Convert.ToHexString(SHA256.HashData(stream)).Equals(ExpectedHash, StringComparison.OrdinalIgnoreCase))
            throw new GenerationException("BASELINE_CHANGED", "Original target archive differs from the reviewed contract.");
        stream.Position = 0;
        using var zip = new ZipArchive(stream, ZipArchiveMode.Read);
        var entry = zip.GetEntry("BTS_Office_Employee/" + relativePath) ?? throw new GenerationException("BASELINE_FILE", "Reviewed source file missing.");
        if (entry.Length > 2_000_000) throw new GenerationException("BASELINE_SIZE", "Baseline file too large.");
        using var reader = new StreamReader(entry.Open(), Encoding.UTF8);
        var content = reader.ReadToEnd();
        return (content, Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content))).ToLowerInvariant());
    }
}
