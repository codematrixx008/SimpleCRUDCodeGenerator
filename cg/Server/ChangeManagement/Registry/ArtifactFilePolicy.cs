using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;

namespace CodeGenerator.Api.Generation.Registry;

public enum ArtifactLanguage { TypeScript, CSharp, Json, Xml, Text, Binary, Sql }
public enum ArtifactContentKind { Text, Binary }

/// <summary>Closed output policy shared by planning, reads, manifests and transaction recovery.</summary>
public static class ArtifactFilePolicy
{
    private static readonly HashSet<string> RootFiles = new(StringComparer.Ordinal)
    { ".gitignore", ".editorconfig", "README.md", "LICENSE", "NOTICE", "LICENSE.md", ".npmignore", "global.json", "NuGet.config", "Directory.Build.props", "Directory.Build.targets" };
    private static readonly HashSet<string> Forbidden = new(StringComparer.OrdinalIgnoreCase)
    { ".git", ".codegen", "node_modules", "bin", "obj", "dist", ".vs", "baseline", ".ssh", ".aws", "App_Data" };
    private static readonly HashSet<string> TextExtensions = new(StringComparer.OrdinalIgnoreCase)
    { ".ts", ".tsx", ".mts", ".mjs", ".cjs", ".js", ".css", ".html", ".cs", ".csproj", ".sln", ".slnx", ".props", ".targets", ".json", ".xml", ".resx", ".config", ".md", ".csv", ".txt", ".svg", ".ps1", ".sh", ".sql" };
    private static readonly HashSet<string> BinaryExtensions = new(StringComparer.OrdinalIgnoreCase)
    { ".png", ".jpg", ".jpeg", ".gif", ".ico", ".webp", ".woff", ".woff2", ".ttf" };

    // Exact, non-secret tooling files in the reviewed HRMS copy manifest. No general
    // allowance for .env, Python, batch files or arbitrary dotfiles.
    private static readonly HashSet<string> HrmsCopyPaths = new(StringComparer.Ordinal)
    { "AGENTS.md", "START_HERE.md", "APPLICATION_REPOSITORY_RULES.md", "APPLICATION_APP_CHOICE_RULES.md", "APPLICATION_NAVIGATION_RULES.md", "APPLICATION_FORM_SECTION_RULES.md", "APPLICATION_GRID_TOOLBAR_RULES.md", "APPLICATION_LOGGING_RULES.md", "APPLICATION_SERVICE_DATABASE_RULES.md", "client/.env.example", "client/.prettierignore", "server/tools/verify_server_write_refactor.py", "database/Utilities/BuildCombinedSql.bat" };

    public static bool IsHrmsCopyOnlyPath(string path) => HrmsCopyPaths.Contains(path);

    public static void Validate(string path)
    {
        var parts = path?.Split('/') ?? [];
        if (string.IsNullOrWhiteSpace(path) || path.Length > 500 || parts.Length == 0 ||
            parts.Any(p => !Regex.IsMatch(p, @"^[A-Za-z0-9_.-]+$") || p is "." or ".." || p.EndsWith('.') ||
                Forbidden.Contains(p) || Regex.IsMatch(p.Split('.')[0], @"^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$", RegexOptions.IgnoreCase)))
            throw new GenerationException("OUTPUT_PATH", "Unsafe target-relative artifact path.");
        if (HrmsCopyPaths.Contains(path)) return;
        var file = parts[^1];
        if (file.StartsWith(".env", StringComparison.OrdinalIgnoreCase) || file.Contains(".local.", StringComparison.OrdinalIgnoreCase) ||
            file.Equals("appsettings.Development.json", StringComparison.OrdinalIgnoreCase) || file.Contains("secret", StringComparison.OrdinalIgnoreCase))
            throw new GenerationException("OUTPUT_PATH", "Local configuration and secrets are excluded from generated output.");
        var allowedArea = parts.Length > 1 && parts[0] is "client" or "server" or "scripts" or "database" or "assets" or "docs" or "HANDOFF";
        var rootFile = parts.Length == 1 && (RootFiles.Contains(file) || Path.GetExtension(file) is ".sln" or ".slnx");
        if ((!allowedArea && !rootFile) || (!RootFiles.Contains(file) && !TextExtensions.Contains(Path.GetExtension(file)) && !BinaryExtensions.Contains(Path.GetExtension(file))))
            throw new GenerationException("OUTPUT_PATH", "Artifact area or extension is not in the reviewed output policy.");
    }

    public static ArtifactContentKind Kind(string path) => BinaryExtensions.Contains(Path.GetExtension(path)) ? ArtifactContentKind.Binary : ArtifactContentKind.Text;
    public static ArtifactLanguage Language(string path) => Path.GetExtension(path).ToLowerInvariant() switch
    {
        ".ts" or ".tsx" or ".mts" or ".mjs" or ".cjs" or ".js" => ArtifactLanguage.TypeScript,
        ".cs" => ArtifactLanguage.CSharp,
        ".json" => ArtifactLanguage.Json,
        ".xml" or ".resx" or ".csproj" or ".slnx" or ".props" or ".targets" or ".config" or ".svg" => ArtifactLanguage.Xml,
        ".sql" => ArtifactLanguage.Sql,
        _ => Kind(path) == ArtifactContentKind.Binary ? ArtifactLanguage.Binary : ArtifactLanguage.Text
    };
}
