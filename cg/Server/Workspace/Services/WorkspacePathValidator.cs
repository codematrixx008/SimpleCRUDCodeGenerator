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
        if (!configured && !local)
            throw new WorkspaceException("WORKSPACE_ROOT_DENIED", "Register this exact project directory in Local Development Setup.", 403);
        return root;
    }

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
        CheckAncestors(root);
        return root;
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
