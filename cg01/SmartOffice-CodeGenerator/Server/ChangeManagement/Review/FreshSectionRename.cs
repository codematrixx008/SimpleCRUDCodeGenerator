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
        WorkspaceManifest manifest, int pageId, ModelPreviewChange[] candidates, CancellationToken ct, bool requirePlannedHosts = false)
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
            // An output bundle already has a hashed integration descriptor. Never synthesize
            // extra host rewrites after that descriptor was generated; require a complete plan.
            if(requirePlannedHosts && candidates.Any(f => reference.IsMatch(f.GeneratedContent)))
                throw new WorkspaceException("SECTION_RENAME_REFERENCE", "A generated candidate still refers to the former section: " + prior.RelativePath);
            var root = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "client/src");
            var scanned = 0;
            foreach (var path in Directory.EnumerateFiles(root, "*", new EnumerationOptions { RecurseSubdirectories = true, AttributesToSkip = FileAttributes.ReparsePoint }))
            {
                ct.ThrowIfCancellationRequested();
                if(requirePlannedHosts && ++scanned > WorkspaceCapacity.MaximumArtifacts)
                    throw new WorkspaceException("SECTION_RENAME_REVIEW", "Too many existing output paths to review safely.");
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
                if(requirePlannedHosts)
                    throw new WorkspaceException("SECTION_RENAME_REFERENCE", "Include and regenerate the former section consumer: " + relative);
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
    internal sealed record OutputPlan(ManifestArtifact[] Retired, ProjectPreviewIssue[] Issues);

    internal static OutputPlan ResolveOutput(WorkspaceContext workspace, WorkspaceSourceReader sources, WorkspaceManifest manifest,
        ModelPreviewChange[] candidates, IReadOnlySet<int> retirePageIds, CancellationToken ct)
    {
        var byId = candidates.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).ToDictionary(f =>
            FreshWorkspacePolicy.ArtifactId(f.OwnerDesignPageId ?? f.ContributorPageIds?.FirstOrDefault() ?? 0,f.TemplateId,f.RelativePath,f.OwnerDesignPageId));
        var renderedOwners = candidates.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath) && !FreshWorkspacePolicy.IsSql(f.RelativePath)).Select(f => f.OwnerDesignPageId).OfType<int>().ToHashSet();
        var retired = new List<ManifestArtifact>(); var issues = new List<ProjectPreviewIssue>();
        foreach (var prior in manifest.Artifacts.Values.Where(a => !FreshWorkspacePolicy.IsOutputBundle(a.RelativePath)))
        {
            var owner = GenerationOnlyBundle.Owner(prior.ArtifactId);
            var moved = byId.TryGetValue(prior.ArtifactId,out var next) && prior.RelativePath != next.RelativePath;
            var obsolete = !byId.ContainsKey(prior.ArtifactId) && owner is int page && (retirePageIds.Contains(page) || renderedOwners.Contains(page) && !FreshWorkspacePolicy.IsSql(prior.RelativePath));
            if (!moved && !obsolete) continue;
            var old = sources.Read(workspace,prior.RelativePath);
            if (prior.Ownership != "Generated" || owner is null || old.Exists && (old.Hash != prior.GeneratedHash || old.Hash != prior.AppliedHash))
            { issues.Add(new("OUTPUT_RETIREMENT_CONFLICT","Preserve and review manually modified owned artifact: " + prior.RelativePath,owner)); continue; }
            if (candidates.Any(f => f.RelativePath == prior.RelativePath))
            { issues.Add(new("OUTPUT_RETIREMENT_IDENTITY","Another artifact still occupies the old path: " + prior.RelativePath,owner)); continue; }
            retired.Add(prior);
        }
        return new(retired.OrderBy(r => r.RelativePath,StringComparer.Ordinal).ToArray(),issues.ToArray());
    }

    internal static void ValidateOutputReferences(WorkspaceContext workspace, WorkspaceSourceReader sources,
        ManifestArtifact[] retired, ModelPreviewChange[] prospective, CancellationToken ct, IReadOnlyDictionary<string,string>? priorTexts = null)
    {
        if (retired.Length == 0) return;
        var removedPaths = retired.Select(r => r.RelativePath).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var future = prospective.Where(f => !FreshWorkspacePolicy.IsOutputBundle(f.RelativePath)).ToDictionary(f => f.RelativePath,f => f.GeneratedContent,StringComparer.OrdinalIgnoreCase);
        var paths = new HashSet<string>(future.Keys,StringComparer.OrdinalIgnoreCase); var count=0;
        foreach (var path in Directory.EnumerateFiles(workspace.RootPath,"*",new EnumerationOptions { RecurseSubdirectories=true,AttributesToSkip=FileAttributes.ReparsePoint }))
        {
            ct.ThrowIfCancellationRequested();
            if (++count > WorkspaceCapacity.MaximumArtifacts) throw new WorkspaceException("OUTPUT_RETIREMENT_REFERENCE","Output is too large for bounded dependency review.");
            paths.Add(Path.GetRelativePath(workspace.RootPath,path).Replace('\\','/'));
        }
        var imports = new Regex("(?:from\\s*|import\\s*\\(\\s*|import\\s*)['\"](?<path>\\.[^'\"]+)['\"]",RegexOptions.CultureInvariant);
        foreach (var path in paths.Where(p => !removedPaths.Contains(p) && !FreshWorkspacePolicy.IsOutputBundle(p)))
        {
            ct.ThrowIfCancellationRequested();
            if (Path.GetExtension(path) is not (".ts" or ".tsx" or ".js" or ".jsx" or ".mjs" or ".cs" or ".json")) continue;
            if (!future.TryGetValue(path,out var text))
            {
                var full = WorkspacePathValidator.ResolveCandidate(workspace.RootPath,path);
                if (new FileInfo(full).Length > WorkspaceSourceReader.MaximumFileBytes) throw new WorkspaceException("OUTPUT_RETIREMENT_REFERENCE","Dependency source exceeds review capacity: " + path);
                text = WorkspaceSourceReader.Decode(File.ReadAllBytes(full)).Text!;
            }
            foreach (Match import in imports.Matches(text))
            {
                var resolved = Path.GetFullPath(Path.Combine(workspace.RootPath,Path.GetDirectoryName(path)!,import.Groups["path"].Value));
                var relative = Path.GetRelativePath(workspace.RootPath,resolved).Replace('\\','/');
                if (retired.Any(r => relative == r.RelativePath || relative == r.RelativePath[..^Path.GetExtension(r.RelativePath).Length]))
                    throw new WorkspaceException("OUTPUT_RETIREMENT_REFERENCE","Review the remaining consumer before retirement: " + path);
            }
            foreach (var old in retired)
            {
                if (text.Contains(old.RelativePath,StringComparison.Ordinal)) throw new WorkspaceException("OUTPUT_RETIREMENT_REFERENCE","Remaining path reference in " + path);
                if (!old.RelativePath.EndsWith(".cs",StringComparison.Ordinal) || !path.EndsWith(".cs",StringComparison.Ordinal)) continue;
                var oldText=priorTexts?.GetValueOrDefault(old.RelativePath) ?? sources.Read(workspace,old.RelativePath).Text;
                if (oldText is null) continue;
                var ns=Regex.Match(oldText,@"namespace\s+([A-Za-z0-9_.]+)").Groups[1].Value;
                var name=Path.GetFileNameWithoutExtension(old.RelativePath);
                var replacementType = future.Values.Any(t => t.Contains("namespace " + ns,StringComparison.Ordinal) && Regex.IsMatch(t,@"\b(?:class|interface|record)\s+" + Regex.Escape(name) + @"\b"));
                if (ns.Length>0 && !replacementType && Regex.IsMatch(text,@"\b" + Regex.Escape(name) + @"\b"))
                    throw new WorkspaceException("OUTPUT_RETIREMENT_REFERENCE","Remaining generated type reference in " + path);
            }
        }
    }

}
