using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.Projects;

public sealed record LocalWorkspaceRequest(string Name, string RootPath, string Mode, string? OutputStorage = null)
{
    internal WorkspaceRegistration ToRegistration() => new(Name, RootPath, Mode, Mode is "New" or WorkspaceModes.GenerationOnly ? WorkspaceTargetContract.BaseProject : WorkspaceTargetContract.Current, OutputStorage: OutputStorage);
}

public sealed record LocalWorkspaceSummary(string WorkspaceId, string Name, string RootPath, string Mode);
public sealed record LocalWorkspaceStatus(string GeneratorLocation, WorkspaceContext? ActiveWorkspace,
    IReadOnlyList<LocalWorkspaceSummary> Registered, string? RestoreError,
    string? DefaultProjectRoot = null, string? DefaultOutputRoot = null);

/// <summary>Local-only setup. Approval is persisted for the selected exact directory, never its parent.</summary>
public sealed class LocalWorkspaceSetupService(WorkspaceStore store, WorkspacePathValidator paths, WorkspaceService workspaces)
{
    private void EnsureEnabled()
    {
        if (!paths.LocalSetupEnabled)
            throw new WorkspaceException("LOCAL_SETUP_DISABLED", "Local development setup is disabled.", 403);
    }

    public LocalWorkspaceStatus Status()
    {
        EnsureEnabled();
        var registrations = store.List().Select(w => new LocalWorkspaceSummary(w.WorkspaceId, w.Name, w.RootPath, w.Mode)).ToArray();
        WorkspaceContext? active = null;
        string? error = null;
        try
        {
            if (store.ReadActiveId() is { } id) active = ReadAvailable(id);
        }
        catch (WorkspaceException ex) { error = ex.Message; }
        catch (IOException) { error = "The saved workspace is unavailable. Choose another project or retry."; }
        catch (UnauthorizedAccessException) { error = "The saved workspace cannot be accessed. Check filesystem permissions."; }
        return new(paths.GeneratorRoot, active, registrations, error, paths.DefaultProjectRoot, paths.DefaultOutputRoot);
    }

    public WorkspaceValidation Validate(LocalWorkspaceRequest request)
    {
        EnsureEnabled();
        var validation = workspaces.ValidateLocal(request.ToRegistration());
        store.EnsureWritable();
        return validation;
    }

    public WorkspaceContext Save(LocalWorkspaceRequest request)
    {
        EnsureEnabled();
        var workspace = workspaces.RegisterLocal(request.ToRegistration());
        return Select(workspace.WorkspaceId);
    }

    public async Task<WorkspaceContext> SaveOutputAsync(LocalWorkspaceRequest request, GenerationMetadataReader reader, CancellationToken ct)
    {
        EnsureEnabled();
        var workspace = await workspaces.RegisterOutputAsync(request.ToRegistration(), true, reader, ct);
        return Select(workspace.WorkspaceId);
    }

    public WorkspaceContext Select(string id)
    {
        EnsureEnabled();
        var workspace = ReadAvailable(id);
        store.SaveActiveId(id);
        return workspace;
    }

    private WorkspaceContext ReadAvailable(string id)
    {
        var workspace = workspaces.GetForSession(id);
        // An existing project may have been moved or deleted since registration.
        if (workspace.Mode == "Existing" &&
            (!Directory.Exists(paths.Resolve(workspace, "client/src")) ||
             !File.Exists(paths.Resolve(workspace, "client/package.json")) ||
             !File.Exists(paths.Resolve(workspace, "server/ptsOffice.Api/ptsOffice.Api.csproj"))))
            throw new WorkspaceException("WORKSPACE_IDENTITY", "The registered SmartOffice project is missing or has moved.");
        return workspace;
    }
}
