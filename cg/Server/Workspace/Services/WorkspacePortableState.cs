using System.Text.Json;

namespace CodeGenerator.Api.Projects;

/// <summary>One portable identity serializer for reviewed Apply and bootstrap copy.</summary>
internal static class WorkspacePortableState
{
    internal static byte[] ProjectBytes(WorkspaceContext workspace) => JsonSerializer.SerializeToUtf8Bytes(new
    {
        version = 2,
        projectId = workspace.EffectiveProjectId,
        name = workspace.ProjectName ?? workspace.Name,
        workspace.TargetContract,
        workspace.MetadataScope,
        layout = new { clientRoot = "client", apiProject = "server/ptsOffice.Api/ptsOffice.Api.csproj", rootNamespace = "ptsOffice.Api" }
    }, WorkspaceStore.Json);

    internal static byte[] ManifestBytes(WorkspaceManifest manifest)
    {
        var bytes = JsonSerializer.SerializeToUtf8Bytes(manifest, WorkspaceStore.Json);
        if (manifest.Artifacts.Count > WorkspaceCapacity.MaximumArtifacts || bytes.Length > WorkspaceCapacity.MaximumStateBytes)
            throw new WorkspaceException("STATE_CAPACITY", "Portable manifest exceeds supported reader capacity.");
        return bytes;
    }
}
