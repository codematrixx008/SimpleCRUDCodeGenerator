using CodeGenerator.Api.Generation.Registry;

namespace CodeGenerator.Api.Projects;

/// <summary>Every read and replace rechecks existing ancestors. Links and case aliases are rejected.</summary>
public sealed class WorkspacePathValidator(IConfiguration configuration, IHostEnvironment environment, WorkspaceStore? store = null)
{
    private static readonly string[] ProtectedSegments =
        [".git", ".codegen", "node_modules", "bin", "obj", "dist", ".vs", "baseline", ".ssh", ".aws"];

    public string Root(string path)
    {
        var root = CandidateRoot(path);
        var approved = configuration.GetSection("Workspaces:ApprovedRoots").Get<string[]>() ?? [];
        var configured = approved.Where(p => !string.IsNullOrWhiteSpace(p)).Any(p =>
            IsWithin(root, WorkspacePathResolver.ResolvePath(environment, p.Trim(), "ApprovedRoots")));
        var local = !configured && LocalSetupEnabled && store is not null && store.List().Any(w =>
            w.LocalApproval && string.Equals(w.RootPath, root, PathComparison));
        var managed = !configured && store is not null && store.List().Any(w => WorkspaceModes.IsOutput(w) &&
            w.OutputStorage == "Managed" && string.Equals(w.RootPath, root, PathComparison) &&
            IsManagedOutput(root));
        if (!configured && !local && !managed)
            throw new WorkspaceException("WORKSPACE_ROOT_DENIED", "Register this exact project directory in Local Development Setup.", 403);
        return root;
    }

    internal bool OutputPublicationEnabled => environment.IsDevelopment() && configuration.GetValue<bool>("Workspaces:EnableFilesystem") && configuration.GetValue<bool>("Workspaces:EnableGenerationOnlyPublish");

    internal bool LocalSetupEnabled => environment.IsDevelopment() &&
        configuration.GetValue<bool>("Workspaces:EnableFilesystem") &&
        configuration.GetValue<bool>("Workspaces:EnableLocalSetup");

    internal string GeneratorRoot => WorkspacePathResolver.GeneratorRoot(environment);
    internal string? DefaultProjectRoot => WorkspacePathResolver.TryResolve(configuration, environment, "DefaultProjectRoot", "../Workspaces/Projects");
    internal string? DefaultOutputRoot => WorkspacePathResolver.TryResolve(configuration, environment, "DefaultOutputRoot", "../Workspaces/GeneratedOutput");

    // Only Local Development Setup may validate an unregistered root. This never grants write access.
    internal string CandidateRoot(string path)
    {
        if (string.IsNullOrWhiteSpace(path) || !Path.IsPathFullyQualified(path) ||
            IsDevicePath(path) || path.Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar).Contains(".."))
            throw new WorkspaceException("WORKSPACE_PATH", "Use an absolute path on the backend host.");
        var root = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path));
        var generator = Path.TrimEndingDirectorySeparator(GeneratorRoot);
        if (string.Equals(root, Path.TrimEndingDirectorySeparator(Path.GetPathRoot(root)!), PathComparison) ||
            string.Equals(root, generator, PathComparison) || IsWithin(root, generator) || IsWithin(generator, root) ||
            root.Split(Path.DirectorySeparatorChar).Any(s => ProtectedSegments.Contains(s, StringComparer.OrdinalIgnoreCase)))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "This destination overlaps a protected location.", 403);
        var source = ConfiguredBootstrapRoot();
        if ((source is not null && Overlaps(root, source)) || Overlaps(root, WorkspacePathResolver.ResolvePath(environment, "../BootstrapSource", "BootstrapSourceRoot")))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "The destination overlaps the external bootstrap source.", 403);
        ProtectOutputState(root);
        CheckAncestors(root);
        return root;
    }

    internal string ManagedOutputRoot() => CandidateRoot(WorkspacePathResolver.Resolve(configuration, environment,
        "GenerationOnlyManagedRoot", "../Workspaces/Managed"));

    // Only explicit local setup may create the configured storage root. Status/read paths remain read-only.
    internal string PrepareManagedOutputRoot(bool local)
    {
        var root = ManagedOutputRoot();
        if (local)
        {
            if (!LocalSetupEnabled) throw new WorkspaceException("LOCAL_SETUP_DISABLED", "Local development setup is disabled.", 403);
            if (store is not null && store.List().Any(w => Overlaps(root, w.RootPath) &&
                !(WorkspaceModes.IsOutput(w) && w.OutputStorage == "Managed" && IsWithin(w.RootPath, root))))
                throw new WorkspaceException("WORKSPACE_PROTECTED", "Managed storage overlaps a registered workspace.", 403);
            EnsureWritableDirectory(root, "Managed output storage");
        }
        else if (!Directory.Exists(root))
            throw new WorkspaceException("OUTPUT_STORAGE_REQUIRED", "Managed storage is unavailable. Use Local Development Setup or configure an existing directory.", 409);
        return root;
    }

    // Prepare only the known default parent, not arbitrary paths typed into the UI.
    internal void PrepareDefaultParent(string root, string mode)
    {
        var parent = mode == "New"
            ? WorkspacePathResolver.TryResolve(configuration, environment, "DefaultProjectRoot", "../Workspaces/Projects")
            : WorkspacePathResolver.TryResolve(configuration, environment, "DefaultOutputRoot", "../Workspaces/GeneratedOutput");
        if (parent is null || !string.Equals(Path.GetDirectoryName(root), parent, PathComparison)) return;
        CandidateRoot(parent);
        if (store is not null && store.List().Any(w => Overlaps(parent, w.RootPath) && !IsWithin(w.RootPath, parent)))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "Default storage overlaps a registered workspace.", 403);
        EnsureWritableDirectory(parent, "Default workspace parent");
    }

    internal static void EnsureWritableDirectory(string root, string purpose)
    {
        CheckAncestors(root);
        try
        {
            Directory.CreateDirectory(root);
            CheckAncestors(root);
            var probe = Path.Combine(root, ".cg-write-probe-" + Guid.NewGuid().ToString("N"));
            try
            {
                // Exercise the same durable atomic create/replace used by registration.
                WorkspaceStore.AtomicBytes(probe, [1]);
                WorkspaceStore.AtomicBytes(probe, [2]);
            }
            finally { if (File.Exists(probe)) File.Delete(probe); }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        {
            throw new WorkspaceException("WORKSPACE_STORAGE", $"{purpose} is not writable: {root}. {ex.Message}", 409);
        }
    }

    internal bool IsManagedOutput(string root) => string.Equals(Path.GetDirectoryName(root), ManagedOutputRoot(), PathComparison) &&
        Guid.TryParseExact(Path.GetFileName(root), "N", out _);

    internal void ProtectOutputState(string root)
    {
        if (store is not null && Overlaps(root, store.RegistrationDirectory))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "Output cannot overlap private registration storage.", 403);
        if (OperatingSystem.IsWindows() && root[Path.GetPathRoot(root)!.Length..].Contains(':'))
            throw new WorkspaceException("WORKSPACE_PATH", "Alternate data streams are not supported.");
    }

    // Reading an Existing workspace never requires the external pack to exist.
    // Only a syntactically valid configured path participates in overlap protection.
    private string? ConfiguredBootstrapRoot()
    {
        return WorkspacePathResolver.TryResolve(configuration, environment, "BootstrapSourceRoot", "../BootstrapSource");
    }

    internal static bool IsProtectedStoragePath(string path) =>
        string.Equals(path, Path.TrimEndingDirectorySeparator(Path.GetPathRoot(path)!), PathComparison) ||
        path.Split(Path.DirectorySeparatorChar).Any(s => ProtectedSegments.Contains(s, StringComparer.OrdinalIgnoreCase));

    internal static bool Overlaps(string first, string second) =>
        string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(first)), Path.TrimEndingDirectorySeparator(Path.GetFullPath(second)), PathComparison) ||
        IsWithin(first, second) || IsWithin(second, first);

    internal string RequireBootstrapSourceRoot(string? targetRoot = null)
    {
        var source = WorkspacePathResolver.Resolve(configuration, environment, "BootstrapSourceRoot", "../BootstrapSource");
        if (string.Equals(source, Path.TrimEndingDirectorySeparator(Path.GetPathRoot(source)!), PathComparison) ||
            Overlaps(source, GeneratorRoot) || (store is not null && Overlaps(source, store.RegistrationDirectory)) || (targetRoot is not null && Overlaps(source, targetRoot)) ||
            source.Split(Path.DirectorySeparatorChar).Any(s => ProtectedSegments.Contains(s, StringComparer.OrdinalIgnoreCase)))
            throw new WorkspaceException("BOOTSTRAP_SOURCE_PROTECTED", "Bootstrap source overlaps a protected location or the destination.", 403);
        if (store is not null && store.List().Any(w => Overlaps(source, w.RootPath)))
            throw new WorkspaceException("BOOTSTRAP_SOURCE_PROTECTED", "Bootstrap source overlaps a registered workspace.", 403);
        CheckAncestors(source);
        if (!Directory.Exists(source)) throw new WorkspaceException("BOOTSTRAP_SOURCE_MISSING", "External AR03 bootstrap source is unavailable: " + source, 409);
        return source;
    }

    public string Source(WorkspaceContext workspace, string relative)
    {
        ValidateSourcePath(workspace, relative);
        return Resolve(workspace, relative);
    }

    // Internal callers with a root approved in the same operation can reuse that approval.
    // ResolveCandidate still checks each path's containment, case aliases and links.
    internal static void ValidateSourcePath(WorkspaceContext workspace, string relative)
    {
        if (WorkspaceModes.IsOutput(workspace))
        {
            if (!CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.AllowsOutputSource(relative))
                throw new WorkspaceException("SOURCE_PATH", "Path outside generation-only output policy.");
            if (CodeGenerator.Api.CodeGeneration.Output.FreshWorkspacePolicy.IsOutputBundle(relative)) return;
        }
        ArtifactRegistry.ValidatePath(relative);
        if (ArtifactFilePolicy.IsHrmsCopyOnlyPath(relative) && !WorkspaceTargetContract.IsHrmsBase(workspace.TargetContract))
            throw new WorkspaceException("SOURCE_PATH", "Reviewed HRMS copy-only path is not part of this target contract.");
    }

    public string Reference(WorkspaceContext workspace, string relative) => Source(workspace, relative);

    public string State(WorkspaceContext workspace, string relative)
    {
        if (!relative.StartsWith(".codegen/", StringComparison.Ordinal) || relative.Length > 500 ||
            relative.Split('/').Any(s => string.IsNullOrEmpty(s) || s is "." or ".." ||
                s.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('.' or '-' or '_'))))
            throw new WorkspaceException("STATE_PATH", "Invalid generator state path.");
        if (WorkspaceModes.IsOutput(workspace))
        {
            Root(workspace.RootPath);
            var state = store?.PrivateStateRoot(workspace.WorkspaceId) ?? throw new WorkspaceException("WORKSPACE_STATE", "Private state store unavailable.");
            return ResolveCandidate(state, relative);
        }
        return Resolve(workspace, relative);
    }

    public string Resolve(WorkspaceContext workspace, string relative)
    {
        return ResolveCandidate(Root(workspace.RootPath), relative);
    }

    internal static string ResolveCandidate(string root, string relative)
    {
        var full = Path.GetFullPath(Path.Combine(root, relative.Replace('/', Path.DirectorySeparatorChar)));
        if (!IsWithin(full, root)) throw new WorkspaceException("SOURCE_PATH", "Path escapes the workspace.");
        CheckAncestors(full);
        return full;
    }

    private static StringComparison PathComparison => OperatingSystem.IsWindows()
        ? StringComparison.OrdinalIgnoreCase : StringComparison.Ordinal;

    // Containment is strict: the root itself is not a writable child.
    public static bool IsWithin(string candidate, string root)
    {
        var normalizedRoot = Path.TrimEndingDirectorySeparator(Path.GetFullPath(root));
        var normalizedCandidate = Path.TrimEndingDirectorySeparator(Path.GetFullPath(candidate));
        if (string.Equals(normalizedCandidate, normalizedRoot, PathComparison)) return false;
        var prefix = Path.EndsInDirectorySeparator(normalizedRoot)
            ? normalizedRoot : normalizedRoot + Path.DirectorySeparatorChar;
        return normalizedCandidate.StartsWith(prefix, PathComparison);
    }

    private static bool IsDevicePath(string path)
    {
        if (!OperatingSystem.IsWindows()) return false;
        var normalized = path.Replace('/', '\\');
        return normalized.StartsWith(@"\\?\", StringComparison.Ordinal) ||
            normalized.StartsWith(@"\\.\", StringComparison.Ordinal);
    }

    public static void CheckAncestors(string path)
    {
        if (IsDevicePath(path)) throw new WorkspaceException("WORKSPACE_PATH", "Device paths are not supported.");
        var full = Path.GetFullPath(path);
        var current = Path.GetPathRoot(full)!;
        var parts = full[current.Length..].Split(Path.DirectorySeparatorChar, StringSplitOptions.RemoveEmptyEntries);
        foreach (var part in parts)
        {
            if (Directory.Exists(current))
            {
                var aliases = Directory.EnumerateFileSystemEntries(current)
                    .Where(p => string.Equals(Path.GetFileName(p), part, StringComparison.OrdinalIgnoreCase)).Take(2).ToArray();
                if (aliases.Length > 1 || (aliases.Length == 1 && Path.GetFileName(aliases[0]) != part))
                    throw new WorkspaceException("PATH_CASE_COLLISION", "A path has a case collision or alias.");
            }
            current = Path.Combine(current, part);
            var info = new FileInfo(current);
            if (info.LinkTarget is not null || (info.Exists && (info.Attributes & FileAttributes.ReparsePoint) != 0) ||
                (Directory.Exists(current) && (File.GetAttributes(current) & FileAttributes.ReparsePoint) != 0))
                throw new WorkspaceException("PATH_LINK", "Symbolic links and reparse points are not supported.");
        }
    }
}
