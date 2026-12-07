using System.Text.RegularExpressions;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Reuse existing retirement/rollback transaction. Only unchanged, generated-owned section files
// may move; external authored imports are reported, never rewritten speculatively.
internal static class FreshSectionRename
{
    internal sealed record Plan(ModelPreviewChange[] Files, ManifestArtifact[] Retired);
    internal static Plan Resolve(WorkspaceContext workspace, WorkspaceSourceReader sources,
        WorkspaceManifest manifest, int pageId, ModelPreviewChange[] candidates, CancellationToken ct)
    {
        var files = candidates.ToDictionary(f => f.RelativePath, StringComparer.OrdinalIgnoreCase);
        var retired = new List<ManifestArtifact>();
        foreach (var next in candidates.Where(f => f.TemplateId == "SG01"))
        {
            var id = FreshWorkspacePolicy.ArtifactId(pageId, next.TemplateId, next.RelativePath, next.OwnerDesignPageId);
            if (!manifest.Artifacts.TryGetValue(id, out var prior) || prior.RelativePath == next.RelativePath) continue;
            var old = sources.Read(workspace, prior.RelativePath);
            if (!FreshWorkspacePolicy.IsSectionRename(prior.ArtifactId, prior.RelativePath) || prior.Ownership != "Generated" ||
                !old.Exists || old.Hash != prior.GeneratedHash || old.Hash != prior.AppliedHash || next.OriginalHash is not null ||
                files.ContainsKey(prior.RelativePath) || Path.GetDirectoryName(prior.RelativePath) != Path.GetDirectoryName(next.RelativePath) ||
                manifest.Artifacts.Values.Any(a => string.Equals(a.RelativePath, next.RelativePath, StringComparison.OrdinalIgnoreCase)))
                throw new WorkspaceException("SECTION_RENAME_REVIEW", "Resolve existing file ownership or developer changes before renaming " + prior.RelativePath);
            var oldName = Path.GetFileNameWithoutExtension(prior.RelativePath);
            var newName = Path.GetFileNameWithoutExtension(next.RelativePath);
            var module = prior.RelativePath.Split('/')[3];
            var alias = "SectionDesign" + next.OwnerDesignPageId;
            var oldImport = $"import {{ {oldName} as {alias} }} from '../../{module}/sections/{oldName}';";
            var newImport = $"import {{ {newName} as {alias} }} from '../../{module}/sections/{newName}';";
            // Exact generated import rewrite, including hosts outside the selected page. Other import
            // styles must be reviewed, rather than silently deleting an authored dependency.
            var reference = new Regex(@"(?:/|\./)" + Regex.Escape(oldName) + @"(?:\.tsx?)?['""`]", RegexOptions.CultureInvariant);
            var root = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "client/src");
            foreach (var path in Directory.EnumerateFiles(root, "*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint }))
            {
                ct.ThrowIfCancellationRequested();
                if (Path.GetExtension(path) is not (".ts" or ".tsx" or ".js" or ".jsx" or ".mjs" or ".mts")) continue;
                var relative = Path.GetRelativePath(workspace.RootPath, path).Replace('\\', '/');
                if (relative == prior.RelativePath) continue;
                var current = sources.Read(workspace, relative);
                if (current.Text is not string text || !reference.IsMatch(text)) continue;
                if (files.TryGetValue(relative, out var planned))
                {
                    var owned = manifest.Artifacts.Values.SingleOrDefault(a => a.RelativePath == relative);
                    if (owned is null || owned.Ownership != "Generated" || current.Hash != owned.GeneratedHash || current.Hash != owned.AppliedHash || reference.IsMatch(planned.GeneratedContent))
                        throw new WorkspaceException("SECTION_RENAME_REFERENCE", "Regenerate or review old component import in " + relative);
                    continue;
                }
                var host = manifest.Artifacts.Values.SingleOrDefault(a => a.RelativePath == relative);
                if (host is null || host.Ownership != "Generated" || current.Hash != host.GeneratedHash || current.Hash != host.AppliedHash ||
                    !host.ArtifactId.StartsWith("fresh.page.", StringComparison.Ordinal) || !host.ArtifactId.EndsWith(".R05", StringComparison.Ordinal) ||
                    !int.TryParse(host.ArtifactId.Split('.')[2], out var ownerId) || ownerId <= 0 || !text.Contains(oldImport, StringComparison.Ordinal))
                    throw new WorkspaceException("SECTION_RENAME_REFERENCE", "Review authored or modified component import in " + relative);
                var updated = text.Replace(oldImport, newImport, StringComparison.Ordinal);
                if (reference.IsMatch(updated)) throw new WorkspaceException("SECTION_RENAME_REFERENCE", "Review additional component imports in " + relative);
                files.Add(relative, WorkspaceModelPreview.Compare(workspace, sources, [new("R05", relative, updated, ownerId)], ct).Single());
            }
            retired.Add(prior);
        }
        return new(files.Values.OrderBy(f => f.RelativePath, StringComparer.Ordinal).ToArray(), retired.ToArray());
    }
}
