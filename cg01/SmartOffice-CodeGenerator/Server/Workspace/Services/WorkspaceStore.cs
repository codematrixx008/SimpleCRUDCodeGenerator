using System.Text.Json;

namespace CodeGenerator.Api.Projects;

/// <summary>Machine-local registrations are separate from portable project identity.</summary>
public sealed class WorkspaceStore(IHostEnvironment environment, IConfiguration configuration)
{
    private readonly object _gate = new();
    private readonly Lazy<string> _resolvedDirectory = new(() => WorkspacePathResolver.Resolve(configuration, environment, "RegistrationDirectory", "../WorkspaceState"));
    private string _directory => _resolvedDirectory.Value;
    internal static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { WriteIndented = true };

    internal string RegistrationDirectory => _directory;

    internal void EnsureWritable()
    {
        // Legacy explicit App_Data paths remain supported; never write registrations into the bootstrap pack or a workspace.
        var generator = WorkspacePathResolver.GeneratorRoot(environment);
        var bootstrap = WorkspacePathResolver.TryResolve(configuration, environment, "BootstrapSourceRoot", "../BootstrapSource");
        var managed = WorkspacePathResolver.TryResolve(configuration, environment, "GenerationOnlyManagedRoot", "../Workspaces/Managed");
        var siblingBootstrap = WorkspacePathResolver.ResolvePath(environment, "../BootstrapSource", "BootstrapSourceRoot");
        if (WorkspacePathValidator.IsProtectedStoragePath(_directory) ||
            WorkspacePathValidator.Overlaps(_directory, siblingBootstrap) ||
            (bootstrap is not null && WorkspacePathValidator.Overlaps(_directory, bootstrap)) ||
            (managed is not null && WorkspacePathValidator.Overlaps(_directory, managed)) ||
            WorkspacePathValidator.Overlaps(_directory, generator) && !WorkspacePathValidator.IsWithin(_directory, Path.Combine(environment.ContentRootPath, "App_Data")) ||
            List().Any(w => WorkspacePathValidator.Overlaps(_directory, w.RootPath)))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "Private registration storage overlaps protected source or workspace storage.", 403);
        WorkspacePathValidator.EnsureWritableDirectory(_directory, "Private registration storage");
    }

    internal string PrivateStateRoot(string id)
    {
        if (!Guid.TryParseExact(id, "N", out _)) throw new WorkspaceException("WORKSPACE_NOT_FOUND", "Unknown workspace.", 404);
        return WorkspacePathValidator.ResolveCandidate(_directory, "output-state/" + id);
    }

    public WorkspaceContext Get(string id)
    {
        lock (_gate)
        {
            if (!Guid.TryParseExact(id, "N", out _)) throw new WorkspaceException("WORKSPACE_NOT_FOUND", "Unknown workspace.", 404);
            var path = Path.Combine(_directory, id + ".json");
            if (!File.Exists(path)) throw new WorkspaceException("WORKSPACE_NOT_FOUND", "Unknown workspace.", 404);
            WorkspacePathValidator.CheckAncestors(path);
            if (new FileInfo(path).Length > 200_000) throw new WorkspaceException("WORKSPACE_STATE", "Registration is too large.");
            try { return JsonSerializer.Deserialize<WorkspaceContext>(File.ReadAllBytes(path), Json)
                ?? throw new WorkspaceException("WORKSPACE_STATE", "Invalid registration."); }
            catch (JsonException) { throw new WorkspaceException("WORKSPACE_STATE", "Corrupt workspace registration."); }
        }
    }

    public IReadOnlyList<WorkspaceContext> List()
    {
        lock (_gate)
        {
            if (!Directory.Exists(_directory)) return [];
            WorkspacePathValidator.CheckAncestors(_directory);
            var files = Directory.EnumerateFiles(_directory, "*.json").Take(101).ToArray();
            if (files.Length > 100) throw new WorkspaceException("WORKSPACE_LIMIT", "Workspace registration limit reached.");
            return files.Select(p => Get(Path.GetFileNameWithoutExtension(p))).ToArray();
        }
    }

    public WorkspaceContext Register(WorkspaceContext proposed, Action<WorkspaceContext>? initialize = null, Action<WorkspaceContext>? abortInitialization = null)
    {
        lock (_gate)
        {
            EnsureWritable();
            var lockPath = Path.Combine(_directory, "registration.lock");
            WorkspacePathValidator.CheckAncestors(lockPath);
            using var registrationLock = new FileStream(lockPath, FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
            var registered = List();
            var existing = registered.SingleOrDefault(w => string.Equals(w.RootPath, proposed.RootPath,
                OperatingSystem.IsWindows() ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal));
            if (registered.Any(w => (WorkspaceModes.IsOutput(w) || WorkspaceModes.IsOutput(proposed)) &&
                WorkspacePathValidator.Overlaps(w.RootPath, proposed.RootPath)))
                throw new WorkspaceException("WORKSPACE_OUTPUT_OVERLAP", "Select the registered output workspace or a separate empty output directory.", 409);
            if (existing is not null)
            {
                if (proposed.LocalApproval && !existing.LocalApproval)
                {
                    existing = existing with { LocalApproval = true };
                    Save(existing);
                }
                return existing;
            }
            if (registered.Count >= 100) throw new WorkspaceException("WORKSPACE_LIMIT", "Workspace registration limit reached.");
            try
            {
                initialize?.Invoke(proposed);
                Save(proposed);
                return proposed;
            }
            catch
            {
                if (!File.Exists(Path.Combine(_directory, proposed.WorkspaceId + ".json"))) abortInitialization?.Invoke(proposed);
                throw;
            }
        }
    }

    public void Save(WorkspaceContext workspace)
    {
        lock (_gate)
        {
            WorkspacePathValidator.CheckAncestors(_directory);
            Directory.CreateDirectory(_directory);
            var path = Path.Combine(_directory, workspace.WorkspaceId + ".json");
            WorkspacePathValidator.CheckAncestors(path);
            AtomicBytes(path, JsonSerializer.SerializeToUtf8Bytes(workspace, Json));
        }
    }

    public string? ReadActiveId()
    {
        lock (_gate)
        {
            var path = Path.Combine(_directory, "active-workspace.txt");
            WorkspacePathValidator.CheckAncestors(path);
            if (!File.Exists(path)) return null;
            if (new FileInfo(path).Length > 64) throw new WorkspaceException("WORKSPACE_STATE", "Invalid active workspace state.");
            var id = File.ReadAllText(path).Trim();
            if (!Guid.TryParseExact(id, "N", out _)) throw new WorkspaceException("WORKSPACE_STATE", "Invalid active workspace state.");
            return id;
        }
    }

    public void SaveActiveId(string id)
    {
        lock (_gate)
        {
            Get(id);
            var path = Path.Combine(_directory, "active-workspace.txt");
            WorkspacePathValidator.CheckAncestors(path);
            AtomicBytes(path, System.Text.Encoding.UTF8.GetBytes(id));
        }
    }

    internal static void AtomicBytes(string path, byte[] bytes)
    {
        var existingMode = !OperatingSystem.IsWindows() && File.Exists(path) ? File.GetUnixFileMode(path) : (UnixFileMode?)null;
        var temporary = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            using (var stream = new FileStream(temporary, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                4096, FileOptions.WriteThrough))
            {
                if (!OperatingSystem.IsWindows()) File.SetUnixFileMode(temporary, existingMode ?? (UnixFileMode.UserRead | UnixFileMode.UserWrite));
                stream.Write(bytes);
                stream.Flush(true);
            }
            WorkspacePathValidator.CheckAncestors(path);
            File.Move(temporary, path, true);
        }
        finally { if (File.Exists(temporary)) File.Delete(temporary); }
    }
}
