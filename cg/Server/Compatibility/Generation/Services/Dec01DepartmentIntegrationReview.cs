using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

public sealed record DepartmentIntegrationReviewResult(string Fingerprint, IReadOnlyList<RenderedArtifact> Artifacts);
public sealed record DepartmentIntegrationDownloadRequest(int PageId, int ChildTabId, string ExpectedRevision, string ExpectedFingerprint);

/// <summary>Build a fresh, disposable HRMS source review only. Never write to a target workspace or execute SQL.</summary>
public static class Dec01DepartmentIntegrationReview
{
    public const string PopupPath = "client/src/modules/departments/popups/DepartmentManagePopup.tsx";
    private const string PopupHash = "8e9d5471b523455a928a0ed06a61b57cf002c716349419ad4c9721af73e20303";
    private sealed record SharedEntry(string Path, string BaseHash, string ReferenceHash);
    private static readonly SharedEntry[] Shared =
    [
        new("client/src/app/config/sidebarMenu.ts", "8efda0eac7d17406a54a1032e8fb0c406de88204ffa4d2f2925be7a42ac0ae04", "04abc457a363b4b100e29cd4a533213bd318a747318326a97e8e61fc6b808194"),
        new("client/src/app/providers/AppOptionActions.tsx", "23d1ef03a49071d575ededf3c1dc1087f98554653dcebe7196b196c66c7efea4", "612f31807afc93efa41a63adf223b9e78d824abfc283771c6c94805dd0ff112e"),
        new("server/ptsOffice.Api/Program.cs", "a33f0c5fe2bcd0f594268d25d36dbb5cd597eb78c5b3c047c625e7288e764544", "3cf4e661da2d22f36423111506caae3e284191491cce94faeac601233fe67484")
    ];
    public static bool AllowsReferencePath(string path) => path == PopupPath || Shared.Any(s => s.Path == path);
    private static string Hash(byte[] data) => Convert.ToHexString(SHA256.HashData(data)).ToLowerInvariant();
    private static string Hash(string text) => Hash(Encoding.UTF8.GetBytes(text));
    private static GenerationException Invalid(string detail) => new("DEC01_INTEGRATION_SCOPE", detail);

    public static DepartmentIntegrationReviewResult Build(ProjectGenerationResult baseProject,
        IReadOnlyList<RenderedArtifact> react, IReadOnlyList<RenderedArtifact> backend, BaselineSourceReader baseline, string revision)
    {
        if (string.IsNullOrWhiteSpace(revision)) throw Invalid("A committed revision is required.");
        var baseFiles = baseProject.Artifacts.ToDictionary(a => a.RelativePath, StringComparer.OrdinalIgnoreCase);
        if (baseFiles.Count != 1707 || baseFiles.Values.Any(a => a.ExactCopyBytes is null || Hash(a.Bytes()) != a.ContentHash))
            throw Invalid("Expected the verified exact-byte HRMS Base.");
        var generated = react.Concat(backend).ToArray();
        if (react.Count != 14 || backend.Count != 11 || generated.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != 25 ||
            react.Any(a => !Dec01DepartmentReactReview.AllowsPath(a.RelativePath)) || backend.Any(a => !Dec01DepartmentBackendReview.AllowsPath(a.RelativePath)) ||
            generated.Any(a => baseFiles.ContainsKey(a.RelativePath) || a.ExactCopyBytes is not null || a.ContentKind != "Text" || Hash(a.Content) != a.ContentHash))
            throw Invalid("Expected exactly the twenty-five validated, non-overlapping generated module files.");
        if (baseFiles.ContainsKey(PopupPath)) throw Invalid("The protected management popup already exists in Base.");
        var files = generated.ToList();
        var popup = baseline.ReadDec01DepartmentIntegrationSource(PopupPath);
        if (popup.Hash != PopupHash) throw Invalid("Management popup differs from reviewed source.");
        files.Add(new("ProtectedSourceCopy", PopupPath, popup.Content, "Dec01-Protected", popup.Hash, 0, null, null, revision,
            [new("PROTECTED_COPY_REVIEW", "warning", "Existing developer-owned management popup copied from the pinned reference, not generated.")]));
        foreach (var entry in Shared)
        {
            if (!baseFiles.TryGetValue(entry.Path, out var original) || original.ContentHash != entry.BaseHash || Hash(original.Content) != entry.BaseHash)
                throw Invalid("Shared Base registration changed: " + entry.Path);
            var candidate = baseline.ReadDec01DepartmentIntegrationSource(entry.Path);
            if (candidate.Hash != entry.ReferenceHash) throw Invalid("Shared reference registration changed: " + entry.Path);
            // The pinned before/after pairs are the exact inverse of the reviewed P01 separation diff.
            // This is only a fresh source export, not permission to replace a developer's shared file.
            files.Add(new("SharedRegistrationReview", entry.Path, candidate.Content, "Dec01-Registration", candidate.Hash, 0,
                original.Content, original.ContentHash, revision, [new("SHARED_REGION_REVIEW", "warning", "Exact pinned registration restoration for a fresh Base only; not authorized for workspace overwrite.")]));
        }
        var ordered = files.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray();
        return new(GenerationPlanner.Fingerprint(new { Revision = revision, Base = ProjectSkeletonProvider.HrmsManifestHash,
            Reference = ProjectSkeletonProvider.HrmsReferenceHash, Files = ordered.Select(a => new { a.RelativePath, a.ContentHash }) }), ordered);
    }

    public static byte[] CreateFreshZip(ProjectGenerationResult baseProject, DepartmentIntegrationReviewResult review, string expectedFingerprint, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(expectedFingerprint) || review.Fingerprint != expectedFingerprint)
            throw new GenerationException("STALE_PLAN", "Rebuild the Department integration review before exporting.");
        var output = baseProject.Artifacts.ToDictionary(a => a.RelativePath, a => a.Bytes(), StringComparer.OrdinalIgnoreCase);
        foreach (var item in review.Artifacts)
        {
            ct.ThrowIfCancellationRequested();
            if (Hash(item.Bytes()) != item.ContentHash) throw Invalid("Output hash changed: " + item.RelativePath);
            if (item.ArtifactType == "SharedRegistrationReview")
            {
                var shared = Shared.SingleOrDefault(s => s.Path == item.RelativePath);
                if (shared is null || !output.TryGetValue(item.RelativePath, out var before) || Hash(before) != shared.BaseHash || item.ContentHash != shared.ReferenceHash)
                    throw Invalid("Unexpected shared registration replacement.");
                output[item.RelativePath] = item.Bytes();
            }
            else if ((!Dec01DepartmentReactReview.AllowsPath(item.RelativePath) && !Dec01DepartmentBackendReview.AllowsPath(item.RelativePath) && item.RelativePath != PopupPath) ||
                     !output.TryAdd(item.RelativePath, item.Bytes()))
                throw Invalid("Unexpected path or collision: " + item.RelativePath);
        }
        if (review.Artifacts.Count != 29 || output.Count != 1733) throw Invalid("Incomplete fresh source review.");
        using var buffer = new MemoryStream();
        using (var zip = new ZipArchive(buffer, ZipArchiveMode.Create, true))
        {
            foreach (var item in output.OrderBy(x => x.Key, StringComparer.Ordinal))
            {
                ct.ThrowIfCancellationRequested();
                var entry = zip.CreateEntry(item.Key, CompressionLevel.Optimal);
                using var stream = entry.Open();
                stream.Write(item.Value);
            }
            var manifest = zip.CreateEntry("department-integration-review.json");
            using var target = manifest.Open();
            JsonSerializer.Serialize(target, new { review.Fingerprint, Reference = ProjectSkeletonProvider.HrmsReferenceHash,
                Status = "Disposable source review only; native build, live SQL, exact workspace ownership and Apply not accepted.",
                Files = output.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => new { Path = x.Key, Sha256 = Hash(x.Value) }) });
        }
        return buffer.ToArray();
    }
}
