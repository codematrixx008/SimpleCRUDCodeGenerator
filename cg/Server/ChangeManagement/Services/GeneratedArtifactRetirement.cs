using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Only obsolete, unchanged, Generator-owned split contracts may be retired.</summary>
internal static class GeneratedArtifactRetirement
{
    internal static WorkspaceChange[] Inspect(ProjectGenerationResult result, WorkspaceContext workspace,
        WorkspaceManifest manifest, WorkspaceSourceReader sources, GeneratedSnapshotStore snapshots)
    {
        var changes = new List<WorkspaceChange>();
        foreach (var primary in result.Plan.Artifacts.Where(a => a.Artifact.ArtifactType == "RepositoryInterface"))
        {
            var artifact = primary.Artifact;
            var file = Path.GetFileName(artifact.RelativePath);
            if (!file.StartsWith('I') || !file.EndsWith("Repository.cs", StringComparison.Ordinal))
                throw new WorkspaceException("RETIREMENT_CONTRACT", "Flat contract path is not a supported repository identity.");
            var name = file[1..^"Repository.cs".Length];
            var folder = artifact.RelativePath[..(artifact.RelativePath.LastIndexOf('/') + 1)];
            foreach (var old in new[] { (Type: "QueriesInterface", File: "I" + name + "Queries.cs"),
                (Type: "WriteRepositoryInterface", File: "I" + name + "WriteRepository.cs") })
            {
                var id = artifact.ModuleId + "." + old.Type;
                var path = folder + old.File;
                var current = sources.Read(workspace, path);
                if (!manifest.Artifacts.TryGetValue(id, out var owned))
                {
                    if (current.Exists) throw Review(path);
                    continue;
                }
                if (owned.RelativePath != path || owned.Ownership != "Generated" || !current.Exists ||
                    current.Hash != owned.GeneratedHash || current.Hash != owned.AppliedHash)
                    throw Review(path);
                // Missing/corrupt ancestors must not be bypassed by an otherwise matching source hash.
                _ = snapshots.Read(workspace, owned.GeneratedHash);
                var changeId = GenerationPlanner.Fingerprint(new { id, path, Operation = "Retire" });
                changes.Add(new(changeId, id, path, "Retire", current.Hash, WorkspaceSourceReader.Hash([]),
                    current.Text, "", null, current.Text, Operation: "Retire"));
            }
        }
        return changes.ToArray();
    }

    private static WorkspaceException Review(string path) => new("RETIREMENT_REVIEW", "Obsolete contract is missing, authored, edited or not safely owned. Preserve and review it before flat generation: " + path, 409);
}
