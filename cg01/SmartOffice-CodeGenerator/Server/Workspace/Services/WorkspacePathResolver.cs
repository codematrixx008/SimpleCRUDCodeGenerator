namespace CodeGenerator.Api.Projects;

/// <summary>Host configuration only. Relative paths are anchored to the generator, never the process working directory.</summary>
internal static class WorkspacePathResolver
{
    internal static string GeneratorRoot(IHostEnvironment environment)
    {
        var content = Path.GetFullPath(environment.ContentRootPath);
        for (DirectoryInfo? current = new DirectoryInfo(content); current is not null; current = current.Parent)
        {
            if (File.Exists(Path.Combine(current.FullName, "package.json")) &&
                File.Exists(Path.Combine(current.FullName, "Server", "CodeGenerator.Api.csproj")))
                return current.FullName;
        }
        return content;
    }

    internal static string Resolve(IConfiguration configuration, IHostEnvironment environment, string key, string fallback)
    {
        var value = configuration["Workspaces:" + key];
        return ResolvePath(environment, string.IsNullOrWhiteSpace(value) ? fallback : value.Trim(), key);
    }

    internal static string? TryResolve(IConfiguration configuration, IHostEnvironment environment, string key, string fallback)
    {
        try { return Resolve(configuration, environment, key, fallback); }
        catch (WorkspaceException) { return null; }
    }

    internal static string ResolvePath(IHostEnvironment environment, string path, string key)
    {
        try
        {
            if (OperatingSystem.IsWindows())
            {
                var windowsPath = path.Replace('/', '\\');
                if (windowsPath.StartsWith(@"\\?\", StringComparison.Ordinal) || windowsPath.StartsWith(@"\\.\", StringComparison.Ordinal) ||
                    (Path.IsPathRooted(path) && !Path.IsPathFullyQualified(path)))
                    throw new ArgumentException("Device or drive-relative paths are not supported.");
            }
            var full = Path.TrimEndingDirectorySeparator(Path.GetFullPath(path, GeneratorRoot(environment)));
            if (OperatingSystem.IsWindows() && full[Path.GetPathRoot(full)!.Length..].Contains(':'))
                throw new ArgumentException("Alternate data streams are not supported.");
            return full;
        }
        catch (Exception ex) when (ex is ArgumentException or NotSupportedException or PathTooLongException)
        {
            throw new WorkspaceException("WORKSPACE_CONFIG_PATH", $"Invalid Workspaces:{key} path: {ex.Message}", 409);
        }
    }
}
