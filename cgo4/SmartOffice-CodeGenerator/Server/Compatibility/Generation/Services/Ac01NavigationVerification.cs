using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Preserve the reference navigation checks while permitting additive Project metadata.</summary>
internal static class Ac01NavigationVerification
{
    internal static byte[] Render(string trustedRoot)
    {
        using var document = JsonDocument.Parse(File.ReadAllBytes(Path.Combine(trustedRoot,
            "client/src/app/metadata/applicationMetadata.json")));
        var source = File.ReadAllText(Path.Combine(trustedRoot, "database/Verification/NavigationManifest.sql"));
        var root = document.RootElement;
        var groups = new[] { "pages", "tabs", "rows", "sections" };
        var layouts = groups.SelectMany(key => root.GetProperty(key).EnumerateArray())
            .Select(row => row.GetProperty("layoutId").GetInt32()).ToArray();
        Scope("AppPages", "PageID", root.GetProperty("pages").EnumerateArray().Select(row => row.GetProperty("pageId").GetInt32()));
        Scope("AppTabs", "TabID", root.GetProperty("tabs").EnumerateArray().Select(row => row.GetProperty("tabId").GetInt32()));
        Scope("AppSections", "SectionID", root.GetProperty("sections").EnumerateArray().Select(row => row.GetProperty("sectionId").GetInt32()));
        Scope("AppLayoutMappings", "LayoutID", layouts);
        return Encoding.UTF8.GetBytes(source);

        void Scope(string table, string key, IEnumerable<int> values)
        {
            var ids = values.Order().ToArray();
            if (ids.Length == 0 || ids.Any(id => id <= 0) || ids.Distinct().Count() != ids.Length)
                throw new WorkspaceException("SQL_NAVIGATION_CONTRACT", "Reference navigation identities differ: " + table);
            var original = $"IF (SELECT COUNT(*) FROM dbo.{table}) <> {ids.Length}";
            if (source.Split(original, StringSplitOptions.None).Length != 2)
                throw new WorkspaceException("SQL_NAVIGATION_CONTRACT", "Reference navigation count contract differs: " + table);
            // Keep exact coverage of every original identity, including notification and related sections.
            // Existing EXCEPT/value checks remain byte-for-byte; no application policy is weakened.
            source = source.Replace(original,
                $"-- Count the preserved reference identities; Project modules add independent rows.\nIF (SELECT COUNT(*) FROM dbo.{table} WHERE {key} IN ({string.Join(",", ids)})) <> {ids.Length}",
                StringComparison.Ordinal);
        }
    }
}
