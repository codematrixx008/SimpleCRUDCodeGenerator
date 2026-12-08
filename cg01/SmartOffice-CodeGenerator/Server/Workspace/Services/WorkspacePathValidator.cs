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
        var configured = approved.Any(p => Path.IsPathFullyQualified(p) && IsWithin(root, Path.GetFullPath(p)));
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

    internal string GeneratorRoot
    {
        get
        {
            var content = Path.GetFullPath(environment.ContentRootPath);
            var parent = Directory.GetParent(content)?.FullName;
            return parent is not null && File.Exists(Path.Combine(parent, "package.json")) &&
                File.Exists(Path.Combine(content, "CodeGenerator.Api.csproj")) ? parent : content;
        }
    }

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
        if (source is not null && Overlaps(root, source))
            throw new WorkspaceException("WORKSPACE_PROTECTED", "The destination overlaps the external bootstrap source.", 403);
        CheckAncestors(root);
        return root;
    }

    internal string ManagedOutputRoot()
    {
        var configured = configuration["Workspaces:GenerationOnlyManagedRoot"];
        if (string.IsNullOrWhiteSpace(configured))
            throw new WorkspaceException("OUTPUT_STORAGE_REQUIRED", "Configure Workspaces:GenerationOnlyManagedRoot on the backend host.", 409);
        var root = CandidateRoot(configured);
        ProtectOutputState(root);
        if (!Directory.Exists(root)) throw new WorkspaceException("OUTPUT_STORAGE_REQUIRED", "Create the configured managed storage directory first.", 409);
        return root;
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
        var value = configuration["Workspaces:BootstrapSourceRoot"];
        if (string.IsNullOrWhiteSpace(value) || !Path.IsPathFullyQualified(value) || IsDevicePath(value) ||
            value.Split(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar).Contains("..")) return null;
        try { return Path.TrimEndingDirectorySeparator(Path.GetFullPath(value)); }
        catch (ArgumentException) { return null; }
        catch (NotSupportedException) { return null; }
    }

    internal static bool Overlaps(string first, string second) =>
        string.Equals(Path.TrimEndingDirectorySeparator(Path.GetFullPath(first)), Path.TrimEndingDirectorySeparator(Path.GetFullPath(second)), PathComparison) ||
        IsWithin(first, second) || IsWithin(second, first);

    internal string RequireBootstrapSourceRoot(string? targetRoot = null)
    {
        var source = ConfiguredBootstrapRoot() ?? throw new WorkspaceException("BOOTSTRAP_SOURCE_REQUIRED",
            "Configure Workspaces:BootstrapSourceRoot on the backend host with the absolute external AR03 pack location, then refresh the plan. Existing Project does not require it.", 409);
        if (string.Equals(source, Path.TrimEndingDirectorySeparator(Path.GetPathRoot(source)!), PathComparison) ||
            Overlaps(source, GeneratorRoot) || (targetRoot is not null && Overlaps(source, targetRoot)) ||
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
