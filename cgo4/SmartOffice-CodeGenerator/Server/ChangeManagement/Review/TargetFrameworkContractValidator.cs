using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.CodeGeneration.Output;

/// <summary>Read-only, conservative preflight for the current emitted framework contracts.
/// These declaration/rule checks are not a substitute for generated-target compilation or browser acceptance.</summary>
internal static class TargetFrameworkContractValidator
{
    private const string Package = "client/packages/my-bs-controls/";
    private const string Layout = Package + "src/page-framework/layout/BsPageColumns";
    private const string Owner = "client/src/framework/gridById/UnavailableOwnerSectionGrid.tsx";
    private const string Retained = "client/src/framework/gridById/useRetainedGridView.ts";

    // Both modes inspect the same emitted layout/owner/grid features. A target-backed
    // preview verifies actual host source; output mode verifies a reviewed profile.
    internal sealed record EmissionRequirements(bool Owner, string[] OwnerCalls, bool Layout,
        bool Responsive, bool Paired, bool Xl, bool AppFormCss, bool Retained, bool Auth, bool Executor);

    internal static EmissionRequirements Detect(IReadOnlyList<GeneratedFile> files) => new(
        files.Any(f => f.Content.Contains("<UnavailableOwnerSectionGrid", StringComparison.Ordinal)),
        files.SelectMany(f => Regex.Matches(f.Content, @"<UnavailableOwnerSectionGrid\b[\s\S]*?/>").Cast<Match>()).Select(m => m.Value).ToArray(),
        files.Any(f => f.Content.Contains("<BsPageColumns", StringComparison.Ordinal)),
        files.Any(f => f.Content.Contains("responsive=\"container\"", StringComparison.Ordinal)),
        files.Any(f => Has(f.Content, @"\bpairedLabels\b|\bpairedLabel\b")),
        files.Any(f => Has(f.Content, @"<BsPageColumn\b[^>]*\bxl\s*=")),
        files.Any(f => f.Content.Contains("app-section-fields", StringComparison.Ordinal)),
        files.Any(f => f.Content.Contains("useRetainedGridView", StringComparison.Ordinal)),
        files.Any(f => f.Content.Contains("AuthSession.TryRead", StringComparison.Ordinal)),
        files.Any(f => f.TemplateId is "B05" or "B07"));

    internal static IReadOnlyDictionary<string, string?> Validate(IReadOnlyList<GeneratedFile> files,
        WorkspaceContext workspace, WorkspaceSourceReader sources, CancellationToken ct)
    {
        var hashes = new SortedDictionary<string, string?>(StringComparer.Ordinal);
        string Read(string path)
        {
            ct.ThrowIfCancellationRequested();
            var source = sources.Read(workspace, path);
            if (source.Text is null) throw Missing(path, "required text dependency is absent");
            if (hashes.TryGetValue(path, out var old) && old != source.Hash)
                throw new WorkspaceException("STALE_HOST", "Framework dependency changed during validation: " + path, 409);
            hashes[path] = source.Hash;
            return WithoutComments(source.Text);
        }
        var required = Detect(files);
        var ownerCalls = required.OwnerCalls;
        if (required.Owner)
        {
            var text = Read(Owner);
            Require(ownerCalls.Length > 0, Owner, "unrecognized emitted owner-preview JSX");
            ValidateOwner(text, ownerCalls);
        }
        if (required.Layout)
        {
            var packagePath = Package + "package.json";
            var packageText = Read(packagePath);
            // The supported package exposes its typed source barrel. Reject unknown entrypoints
            // rather than treating a file with the right name as a public export.
            try
            {
                using var package = JsonDocument.Parse(packageText);
                var root = package.RootElement;
                Require(root.GetProperty("name").GetString() == "my-bs-controls" &&
                    root.GetProperty("exports").GetProperty(".").GetProperty("types").GetString() == "./src/index.ts" &&
                    root.GetProperty("exports").GetProperty(".").GetProperty("import").GetString() == "./src/index.ts",
                    packagePath, "unrecognized my-bs-controls public entrypoint");
            }
            catch (Exception e) when (e is JsonException or KeyNotFoundException or InvalidOperationException)
            { throw Missing(packagePath, "unrecognized my-bs-controls package exports"); }
            var index = Package + "src/index.ts";
            Require(Has(Read(index), "(?m)^\\s*export\\s+\\*\\s+from\\s+['\"]\\./page-framework['\"]"), index, "page framework public export");
            var page = Package + "src/page-framework/index.ts";
            Require(Has(Read(page), "(?m)^\\s*export\\s+\\*\\s+from\\s+['\"]\\./layout/BsPageColumns['\"]"), page, "page columns public export");
            var text = Read(Layout + ".tsx");
            var responsive = required.Responsive;
            var paired = required.Paired;
            var xl = required.Xl;
            ValidateLayout(text, Read(Layout + ".css"), responsive, paired, xl);
            {
                const string appStyle = "client/src/app/styles/app-form.css";
                var style = Read(appStyle);
                Require(Has(Read("client/src/main.tsx"), "(?m)^\\s*import\\s+['\"]\\./app/styles/app-form\\.css['\"]"), appStyle, "application layout stylesheet import");
                if (required.AppFormCss)
                    Require(Has(style, @"\.app-section-fields\s*\{[^}]*display\s*:\s*grid"), appStyle, "section field grid rules");
                if (responsive) Require(Has(style, @"\.bs-page-columns(?:--grid)?\s*\[\s*data-bs-page-responsive\s*=\s*['"" ]*container['"" ]*\s*\]"), appStyle, "container layout rules");
                if (paired) Require(Has(style, @"data-bs-paired-labels\s*=\s*['"" ]*true") && Has(style, @"data-bs-paired-label\s*=\s*['"" ]*true") && Has(style, @"--app-field-label-width\s*:"), appStyle, "paired label rules");
            }
        }
        if (required.Retained)
        {
            Require(Has(Read(Retained), @"(?m)^\s*export\s+function\s+useRetainedGridView\s*\(\s*gridId\s*:\s*number\s*,\s*contextIds\s*:\s*BsGridByIdContextIds\s*,\s*retainSelection\s*=\s*false\s*\)"), Retained, "retained grid function signature");
        }
        return hashes;
    }

    internal static void ValidateOwner(string text, string[] calls)
    {
        var signature = Regex.Match(text, @"(?m)^\s*export\s+function\s+UnavailableOwnerSectionGrid\s*\(\s*\{(?<args>[^}]*)\}\s*:\s*Pick\s*<\s*BsSectionShellProps\s*,\s*['""]appSectionId['""]\s*>\s*&\s*\{(?<props>[^}]*)\}\s*\)");
        Require(signature.Success, Owner, "unrecognized exported owner-preview signature");
        var args = signature.Groups["args"].Value;
        var props = signature.Groups["props"].Value;
        bool Argument(string name) => Has(args, @"(?:^|,)\s*" + name + @"\s*(?:=|,|$)");
        bool Property(string name, string type) => Has(props, @"(?:^|;)\s*" + name + @"\s*\??\s*:\s*" + type + @"\s*;");
        Require(Argument("appSectionId"), Owner, "appSectionId binding");
        foreach (Match property in Regex.Matches(props, @"(?:^|;)\s*(?<name>[A-Za-z_$][\w$]*)\s*(?<optional>\?)?\s*:"))
        {
            var name = property.Groups["name"].Value;
            if (!property.Groups["optional"].Success)
                Require(calls.All(call => Has(call, @"\s" + Regex.Escape(name) + @"\s*=")), Owner, "new required owner-preview property " + name);
        }
        foreach (var (name, type) in new[] { ("gridId", "number"), ("sectionId", "string"), ("title", "string"), ("message", "string"), ("defaultOpen", "boolean"), ("hasDownloadExports", "boolean") })
            Require(Argument(name) && Property(name, type), Owner, "owner-preview property " + name);
        if (calls.Any(c => Has(c, @"\scollapsible\s*=")))
            Require(Argument("collapsible") && Property("collapsible", "boolean"), Owner, "unsupported collapse setting");
        if (calls.Any(c => Has(c, @"\ssectionMutationVisibility\s*=")))
            Require(Argument("sectionMutationVisibility") && Property("sectionMutationVisibility", @"ComponentProps\s*<\s*typeof\s+BsGridToolbar\s*>\s*\[\s*['""]sectionMutationVisibility['""]\s*\]"), Owner, "unsupported action-visibility setting");
    }

    internal static void ValidateLayout(string text, string css, bool responsive, bool paired, bool xl = false)
    {
        var columns = Regex.Match(text, @"(?m)^\s*export\s+interface\s+BsPageColumnsProps\s*\{(?<props>[^}]*)\}");
        var column = Regex.Match(text, @"(?m)^\s*export\s+interface\s+BsPageColumnProps\s*\{(?<props>[^}]*)\}");
        Require(columns.Success && column.Success && Has(text, @"(?m)^\s*export\s+function\s+BsPageColumns\s*\([^)]*:\s*BsPageColumnsProps\s*\)") && Has(text, @"(?m)^\s*export\s+function\s+BsPageColumn\s*\([^)]*:\s*BsPageColumnProps\s*\)"), Layout + ".tsx", "page column exports and props");
        foreach (var props in new[] { columns.Groups["props"].Value, column.Groups["props"].Value })
        {
            Require(Has(props, @"\bchildren\s*:\s*ReactNode\s*;"), Layout + ".tsx", "children contract");
            foreach (Match property in Regex.Matches(props, @"(?:^|;)\s*(?<name>[A-Za-z_$][\w$]*)\s*(?<optional>\?)?\s*:"))
                Require(property.Groups["optional"].Success || property.Groups["name"].Value == "children", Layout + ".tsx", "new required layout property " + property.Groups["name"].Value);
        }
        Require(Has(columns.Groups["props"].Value, @"\blayout\s*\??\s*:[^;]*['""]grid['""]") && Has(column.Groups["props"].Value, @"\bspan\s*\??\s*:\s*BsPageColumnSpan\s*;") && Has(column.Groups["props"].Value, @"\bclassName\s*\??\s*:\s*string\s*;") && Has(text, @"(?m)^\s*export\s+type\s+BsPageColumnSpan\s*=\s*1\s*\|\s*2\s*\|\s*3\s*\|\s*4\s*\|\s*5\s*\|\s*6\s*\|\s*7\s*\|\s*8\s*\|\s*9\s*\|\s*10\s*\|\s*11\s*\|\s*12\s*;"), Layout + ".tsx", "grid layout and twelve column spans");
        Require(Has(text, "(?m)^\\s*import\\s+['\"]\\./BsPageColumns\\.css['\"]") && Has(css, @"\.bs-page-columns--grid\s*\{[^}]*grid-template-columns\s*:\s*repeat\(\s*12\s*,") && Has(css, @"\.bs-page-columns--grid\s*>\s*\.bs-page-column\s*\{[^}]*grid-column\s*:\s*span\s+var\(\s*--bs-page-column-base"), Layout + ".css", "twelve-track and span stylesheet rules");
        if (xl) Require(Has(column.Groups["props"].Value, @"\bxl\s*\??\s*:\s*BsPageColumnSpan\s*;") &&
            Has(text, @"['"" ]--bs-page-column-xl['"" ]\s*:\s*xl\s*\?\?") &&
            Has(css, @"@media\s*\(\s*min-width\s*:\s*1200px\s*\)\s*\{[^{}]*\.bs-page-columns--grid\s*>\s*\.bs-page-column\s*\{[^}]*grid-column\s*:\s*span\s+var\(\s*--bs-page-column-xl"), Layout + ".tsx", "AR03 xl viewport column contract");
        if (responsive) Require(Has(columns.Groups["props"].Value, @"\bresponsive\s*\??\s*:[^;]*['""]container['""]") && Has(text, @"\bdata-bs-page-responsive\s*=") && Has(css, @"container\s*:\s*bs-nested-columns\s*/\s*inline-size") && Has(css, @"@container\s+bs-nested-columns\s*\(") && Has(css, @"data-bs-page-responsive\s*=\s*['"" ]*container"), Layout + ".tsx", "container-responsive layout contract");
        if (paired) Require(Has(columns.Groups["props"].Value, @"\bpairedLabels\s*\??\s*:\s*boolean\s*;") && Has(column.Groups["props"].Value, @"\bpairedLabel\s*\??\s*:\s*boolean\s*;") && Has(text, @"\bdata-bs-paired-labels\s*=") && Has(text, @"\bdata-bs-paired-label\s*="), Layout + ".tsx", "paired-label layout contract");
    }

    // Keep quoted strings intact while stripping ordinary TS/CSS comments. This is a narrow
    // declaration preflight, not a general TypeScript parser. Unknown structures fail closed.
    internal static string WithoutComments(string text) => Regex.Replace(text,
        "\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`|/\\*[\\s\\S]*?\\*/|//[^\\r\\n]*",
        m => m.Value.StartsWith("//", StringComparison.Ordinal) || m.Value.StartsWith("/*", StringComparison.Ordinal) ? " " : m.Value);
    private static bool Has(string text, string pattern) => Regex.IsMatch(text, pattern, RegexOptions.CultureInvariant, TimeSpan.FromSeconds(2));
    private static void Require(bool condition, string path, string capability) { if (!condition) throw Missing(path, capability); }
    private static WorkspaceException Missing(string path, string capability) => new("FRESH_FRAMEWORK_REVISION", "Linked Real Project framework contract requires review (" + capability + "): " + path, 409);
}
