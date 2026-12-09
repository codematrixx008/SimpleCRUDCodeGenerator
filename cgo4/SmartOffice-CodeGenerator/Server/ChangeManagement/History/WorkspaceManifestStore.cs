using System.Text.Json;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Projects;

public sealed class WorkspaceManifestStore(WorkspacePathValidator paths)
{
    public WorkspaceManifest Read(WorkspaceContext workspace)
    {
        // The portable manifest path is fixed; approve the root once per read, rather
        // than reloading all registrations once for every tracked file.
        var root = paths.Root(workspace.RootPath);
        var path = WorkspaceModes.IsOutput(workspace) ? paths.State(workspace, ".codegen/manifest.json") : WorkspacePathValidator.ResolveCandidate(root, ".codegen/manifest.json");
        if (!File.Exists(path)) return new(1, workspace.WorkspaceId, workspace.TargetContract, new(StringComparer.Ordinal));
        if (new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes) throw new WorkspaceException("MANIFEST_SIZE", "Manifest exceeds size limit.");
        try
        {
            var manifest = JsonSerializer.Deserialize<WorkspaceManifest>(File.ReadAllBytes(path), WorkspaceStore.Json);
            if (manifest is null || manifest.Version is not (1 or 2) || (manifest.ProjectId ?? manifest.WorkspaceId) != workspace.EffectiveProjectId ||
                manifest.TargetContract != workspace.TargetContract || manifest.Artifacts is null || manifest.Artifacts.Count > WorkspaceCapacity.MaximumArtifacts)
                throw new WorkspaceException("MANIFEST_CORRUPT", "Manifest identity or version is invalid.");
            var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            var directories = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
            foreach (var (id, artifact) in manifest.Artifacts)
            {
                if (artifact is null || artifact.ArtifactId != id || (WorkspaceModes.IsOutput(workspace) ? artifact.Ownership != "Generated" || !CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOutputSource(artifact.RelativePath) : WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract)
                        ? !((artifact.Ownership == "BaseCopy" && id.StartsWith("skeleton.", StringComparison.Ordinal)) ||
                            (artifact.Ownership == "Generated" && (id.StartsWith("fresh.", StringComparison.Ordinal) ? WorkspaceTargetContract.IsBaseProject(workspace.TargetContract) && CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsSource(artifact.RelativePath) : CodeGenerator.Api.Generation.Services.StandardModuleWorkspaceIntegration.AllowsPath(artifact.RelativePath)) &&
                             !id.StartsWith("skeleton.", StringComparison.Ordinal)))
                        : artifact.Ownership != "Generated") ||
                    !ValidHash(artifact.GeneratedHash) || !ValidHash(artifact.AppliedHash) || !seen.Add(artifact.RelativePath))
                    throw new WorkspaceException("MANIFEST_CORRUPT", "Manifest has invalid ownership, hash or path collisions.");
                WorkspacePathValidator.ValidateSourcePath(workspace, artifact.RelativePath);
                // BaseCopy ownership is a metadata record, not a request to inspect the
                // entire static application on every status/preview. All actual source
                // reads, writes, dependencies and bootstrap rollback still validate paths.
                var parent = artifact.RelativePath;
                int slash;
                while ((slash = parent.LastIndexOf('/')) >= 0)
                { parent = parent[..slash]; directories.Add(parent); }
                if (artifact.Ownership != "BaseCopy") WorkspacePathValidator.ResolveCandidate(root, artifact.RelativePath);
            }
            if (seen.Overlaps(directories)) throw new WorkspaceException("MANIFEST_CORRUPT", "Manifest contains a file/directory path collision.");
            return manifest;
        }
        catch (JsonException) { throw new WorkspaceException("MANIFEST_CORRUPT", "Manifest is not valid JSON."); }
    }

    public string Fingerprint(WorkspaceContext workspace)
    {
        var path = paths.State(workspace, ".codegen/manifest.json");
        if (!File.Exists(path)) return "absent";
        if (new FileInfo(path).Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("MANIFEST_SIZE", "Manifest exceeds size limit.");
        return WorkspaceSourceReader.Hash(File.ReadAllBytes(path));
    }

    public void Write(WorkspaceContext workspace, WorkspaceManifest manifest)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(manifest, WorkspaceStore.Json);
        if (manifest.Artifacts.Count > WorkspaceCapacity.MaximumArtifacts || bytes.Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("MANIFEST_SIZE", "Manifest exceeds supported reader capacity.");
        var path = paths.State(workspace, ".codegen/manifest.json");
        Directory.CreateDirectory(Path.GetDirectoryName(path)!);
        paths.State(workspace, ".codegen/manifest.json");
        WorkspaceStore.AtomicBytes(path, bytes);
    }

    public static bool ValidHash(string? hash) => hash?.Length == 64 && hash.All(c => char.IsAsciiHexDigitLower(c));
}
