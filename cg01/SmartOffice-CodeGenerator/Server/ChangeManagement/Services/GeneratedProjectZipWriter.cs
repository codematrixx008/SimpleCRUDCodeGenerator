using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Output.Writers;

public sealed class GeneratedProjectZipWriter(BaselineSourceReader baseline)
{
    private static readonly DateTimeOffset FixedTime = new(2000, 1, 1, 0, 0, 0, TimeSpan.Zero);
    public byte[] Create(ProjectGenerationResult result, string mode, CancellationToken ct = default, WorkspaceContext? hrmsWorkspace = null)
    {
        if (mode is not ("GeneratedFilesOnly" or "CompleteTargetProject" or "CuratedProject")) throw new GenerationException("OUTPUT_MODE", "Unsupported output mode.");
        var hrmsCopy = hrmsWorkspace is not null && WorkspaceTargetContract.IsHrmsBase(hrmsWorkspace.TargetContract);
        if (hrmsCopy ? mode != "CuratedProject" || result.Artifacts.Count != (WorkspaceTargetContract.IsBaseProject(hrmsWorkspace!.TargetContract) ? BaseProjectProvider.FileCount : 1707) || result.Artifacts.Any(a => a.ExactCopyBytes is null)
                     : result.Artifacts.Any(a => a.ExactCopyBytes is not null))
            throw new GenerationException("OUTPUT_MODE", "HRMS Base output requires its reviewed copy-only workspace.");
        var planned = result.Plan.Artifacts.Where(a => a.Action == "Generate").ToArray();
        if (planned.Length != result.Artifacts.Count || !planned.Select(a => a.Artifact.RelativePath).ToHashSet(StringComparer.Ordinal).SetEquals(result.Artifacts.Select(a => a.RelativePath)))
            throw new GenerationException("OUTPUT_PLAN", "Output does not match the validated file plan.");
        foreach (var item in result.Artifacts)
        {
            ArtifactRegistry.ValidatePath(item.RelativePath);
            var expected = planned.Single(p => p.Artifact.RelativePath == item.RelativePath).Artifact;
            var actualHash = Convert.ToHexString(SHA256.HashData(item.Bytes())).ToLowerInvariant();
            if (item.ArtifactType != expected.ArtifactType || item.ContentKind != expected.ContentKind.ToString() ||
                item.ContentHash != actualHash || (expected.BaselineBacked
                    ? item.OriginalHash != baseline.Read(expected.OriginalRelativePath).Hash
                    : item.OriginalHash is not null || item.OriginalContent is not null))
                throw new GenerationException("OUTPUT_INTEGRITY", $"Generated content or reviewed source identity differs for {item.RelativePath}.");
        }
        var baselineBacked = planned.Where(a => a.Artifact.BaselineBacked).Select(a => a.Artifact).ToArray();
        if (baselineBacked.Length > 0 || mode == "CompleteTargetProject")
            baseline.ValidateDestinations(baselineBacked);
        if (result.Artifacts.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() != result.Artifacts.Count)
            throw new GenerationException("ARTIFACT_COLLISION", "Duplicate output paths.");
        // A relocated artifact can replace its old entry in a fresh staged archive only when
        // every direct consumer from the pinned AST audit is part of this generation plan.
        // This never removes a file from a user's workspace.
        if (mode == "CompleteTargetProject")
        {
            foreach (var move in planned.Where(a => a.Artifact.BaselineBacked && a.Artifact.RelativePath != a.Artifact.OriginalRelativePath))
            {
                if (move.BaselineConsumers is null || move.BaselineConsumers.Any(path =>
                    !planned.Any(p => p.Artifact.OriginalRelativePath == path && p.RequiredSymbols.Any(r =>
                        result.Plan.Symbols.Any(symbol => symbol.SymbolId == r.SymbolId && symbol.ArtifactId == move.Artifact.ArtifactId)))))
                    throw new GenerationException("OVERLAY_RELOCATION", $"Review authored or unselected consumers before relocating {move.Artifact.ArtifactId}. Use generated-files ZIP and its relocation report.");
            }
        }
        using var buffer = new MemoryStream();
        using (var zip = new ZipArchive(buffer, ZipArchiveMode.Create, true))
        {
            var output = result.Artifacts.ToDictionary(a => a.RelativePath, StringComparer.Ordinal);
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var byOriginal = planned.Where(a => a.Artifact.BaselineBacked)
                .ToDictionary(a => a.Artifact.OriginalRelativePath, StringComparer.Ordinal);
            if (mode == "CompleteTargetProject")
            {
                baseline.CopyArchiveEntries((path, source) =>
                {
                    ct.ThrowIfCancellationRequested();
                    ValidateArchivePath(path);
                    if (!seen.Add(path)) throw new GenerationException("ARCHIVE_COLLISION", "Duplicate baseline path.");
                    if (byOriginal.TryGetValue(path, out var planEntry) && output.TryGetValue(planEntry.Artifact.RelativePath, out var replacement))
                    {
                        var reviewed = baseline.Read(path);
                        if (replacement.OriginalHash != reviewed.Hash) throw new GenerationException("OVERLAY_CONFLICT", $"Original file differs for {path}.");
                        if (replacement.RelativePath == path)
                        {
                            Write(zip, path, replacement.Bytes());
                            output.Remove(path);
                        }
                        // For a reviewed move, omit this old entry and write the replacement after copying the archive.
                    }
                    else
                    {
                        var entry = zip.CreateEntry(path, CompressionLevel.Optimal); entry.LastWriteTime = FixedTime;
                        using var target = entry.Open(); source.CopyTo(target);
                    }
                });
                foreach (var item in output.Values.OrderBy(a => a.RelativePath, StringComparer.Ordinal))
                {
                    var move = planned.Single(p => p.Artifact.RelativePath == item.RelativePath);
                    if (!move.Artifact.BaselineBacked)
                    {
                        if (!seen.Add(item.RelativePath)) throw new GenerationException("OUTPUT_CONFLICT", "New output collides with existing baseline source.");
                        Write(zip, item.RelativePath, item.Bytes());
                        continue;
                    }
                    if (move.Artifact.OriginalRelativePath == item.RelativePath || !seen.Contains(move.Artifact.OriginalRelativePath) || !seen.Add(item.RelativePath))
                        throw new GenerationException("OVERLAY_CONFLICT", "Expected reviewed original file missing or destination conflict; no project was published.");
                    Write(zip, item.RelativePath, item.Bytes());
                }
            }
            else
                foreach (var item in result.Artifacts.OrderBy(a => a.RelativePath, StringComparer.Ordinal))
                {
                    ct.ThrowIfCancellationRequested();
                    Write(zip, item.RelativePath, item.Bytes());
                }
            if (seen.Contains("generation-manifest.json")) throw new GenerationException("ARCHIVE_COLLISION", "Manifest would overwrite an authored file.");
            var manifest = new
            {
                generatorVersion = typeof(GeneratedProjectZipWriter).Assembly.GetName().Version?.ToString(),
                baselineHash = hrmsCopy ? ProjectSkeletonProvider.HrmsReferenceHash : BaselineSourceReader.ExpectedHash,
                planFingerprint = result.Plan.Fingerprint,
                mode,
                verification = "Native target compilation required",
                diagnostics = result.Plan.Diagnostics,
                relocationImports = result.Plan.RelocationImports,
                artifacts = planned.OrderBy(a => a.Artifact.ArtifactId, StringComparer.Ordinal).Select(a => new
                {
                    a.Artifact.ArtifactId,
                    a.Artifact.ArtifactType,
                    a.Artifact.RelativePath,
                    a.Artifact.OriginalRelativePath,
                    ownership = hrmsCopy ? "BaseCopy" : "Generated",
                    contentHash = result.Artifacts.Single(x => x.RelativePath == a.Artifact.RelativePath).ContentHash,
                    templateVersion = result.Artifacts.Single(x => x.RelativePath == a.Artifact.RelativePath).TemplateVersion,
                    fileDependencies = a.FileDependencies,
                    dependencies = a.RequiredSymbols
                }),
                relocationReview = planned.Where(a => a.Artifact.BaselineBacked && a.Artifact.RelativePath != a.Artifact.OriginalRelativePath).Select(a => new
                {
                    from = a.Artifact.OriginalRelativePath,
                    to = a.Artifact.RelativePath,
                    action = mode == "CompleteTargetProject" ? "Reviewed old entry omitted from staged copy only" : "Review existing consumers and old path; never delete automatically"
                })
            };
            Write(zip, "generation-manifest.json", JsonSerializer.SerializeToUtf8Bytes(manifest, new JsonSerializerOptions(JsonSerializerDefaults.Web) { WriteIndented = true }));
            if (hrmsCopy)
                Write(zip, ".codegen/project.json", JsonSerializer.SerializeToUtf8Bytes(new
                {
                    version = 2, projectId = Guid.NewGuid().ToString("N"),
                    name = hrmsWorkspace!.ProjectName ?? hrmsWorkspace.Name,
                    targetContract = WorkspaceTargetContract.IsBaseProject(hrmsWorkspace.TargetContract) ? hrmsWorkspace.TargetContract : WorkspaceTargetContract.HrmsBase, metadataScope = "DefaultConnection",
                    layout = new { clientRoot = "client", apiProject = "server/ptsOffice.Api/ptsOffice.Api.csproj", rootNamespace = "ptsOffice.Api" }
                }, WorkspaceStore.Json));
        }
        return buffer.ToArray();
    }

    // Approved snapshot exports do not read or copy a target application.
    public static byte[] CreateApproved(WorkspaceContext workspace, IEnumerable<(string Path, byte[] Bytes)> files, CancellationToken ct = default)
    {
        using var buffer = new MemoryStream();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        using (var zip = new ZipArchive(buffer, ZipArchiveMode.Create, true))
            foreach (var file in files.OrderBy(f => f.Path, StringComparer.Ordinal))
            {
                ct.ThrowIfCancellationRequested();
                ValidateArchivePath(file.Path);
                WorkspacePathValidator.ValidateSourcePath(workspace, file.Path);
                if (!seen.Add(file.Path)) throw new WorkspaceException("OUTPUT_COLLISION", "Duplicate archive entry.");
                Write(zip, file.Path, file.Bytes);
            }
        return buffer.ToArray();
    }

    private static void Write(ZipArchive zip, string path, byte[] content)
    {
        var entry = zip.CreateEntry(path, CompressionLevel.Optimal); entry.LastWriteTime = FixedTime;
        using var stream = entry.Open(); stream.Write(content);
    }
    private static void ValidateArchivePath(string path)
    {
        if (string.IsNullOrEmpty(path) || path.StartsWith('/') || path.Contains('\\') || path.Contains(':') ||
            path.Split('/').Any(p => p is "" or "." or ".."))
            throw new GenerationException("ARCHIVE_PATH", "Unsafe baseline archive entry.");
    }
}
