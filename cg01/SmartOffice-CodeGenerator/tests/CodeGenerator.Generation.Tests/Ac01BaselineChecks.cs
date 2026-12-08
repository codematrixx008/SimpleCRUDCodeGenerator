using System.Text.Json;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;
using CodeGenerator.Api.Repositories;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;

internal static class Ac01BaselineChecks
{
    internal static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var inventory = Ac01Baseline.Verify(server, default);
        Require(inventory.Length == 1786, "Complete immutable AC01 reference, including Department");
        var provider = new ProjectSkeletonProvider(new TestEnvironment(server));
        var first = provider.PlanAc01("SmartOffice", default);
        var second = provider.PlanAc01("SmartOffice", default);
        Require(first.Plan.Fingerprint == second.Plan.Fingerprint && first.Artifacts.Count == 1788, "Deterministic complete approved composition");
        Require(first.Artifacts.Select(a => a.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() == 1788, "No duplicate paths");
        var revisions = new HashSet<string>(StringComparer.Ordinal) {
            "database/Tables/AppLayoutMappings.sql", "database/Utilities/DatabaseManifest.json",
            "database/Utilities/DatabaseObjectCatalog.md", "database/Utilities/Combined_Setup.sql",
            "client/src/framework/gridById/useOwnerSectionGrid.tsx",
            "client/src/modules/users/hooks/useUserSectionGrid.tsx",
            "client/src/modules/users/sections/UserSessionsSection.tsx",
            "client/src/modules/users/sections/UserActivitySection.tsx"
        };
        foreach (var file in inventory.Where(f => !revisions.Contains(f.RelativePath)))
        {
            var output = first.Artifacts.Single(a => a.RelativePath == file.RelativePath);
            Require(output.ExactCopyBytes is not null && WorkspaceSourceReader.Hash(output.ExactCopyBytes) == file.Sha256,
                "Untouched source bytes: " + file.RelativePath);
        }
        var sql = first.Artifacts.Single(a => a.RelativePath == "database/Tables/AppLayoutMappings.sql").Content;
        Require(sql.Contains("ColumnID IS NOT NULL AND ParentLayoutID IS NOT NULL") && sql.Contains("'CustomControl'"), "Bound and unbound identities retain distinct restrictions");
        Require(!sql.Contains("ALTER TABLE", StringComparison.OrdinalIgnoreCase), "Fresh schema only, no migration");
        using var manifest = JsonDocument.Parse(first.Artifacts.Single(a => a.RelativePath == "database/Utilities/DatabaseManifest.json").Content);
        var objects = manifest.RootElement.GetProperty("objects").EnumerateArray().ToArray();
        Require(objects.Length == 142 && objects.Count(o => o.GetProperty("scope").GetString() == "Project") == 13, "Explicit Project settings-table ownership");
        var accepted = DesignerSchemaPrerequisites.Evaluate(true, sql, true);
        Require(accepted.Compatible && accepted.MissingCapabilities.Length == 0, "Approved schema capabilities");
        var missing = DesignerSchemaPrerequisites.Evaluate(false, "'Page' 'Tab' 'Row' 'Section' 'Control'", false);
        Require(!missing.Compatible && missing.MissingCapabilities.Length == 6, "Original schema gets bounded prerequisites");
        Require(!DesignerSchemaPrerequisites.Evaluate(true, null, true).Compatible, "Missing/untrusted identity fails closed");
        Require(new LocalWorkspaceRequest("test", "/disposable", "New").ToRegistration().TargetContract == WorkspaceTargetContract.Ac01,
            "New local projects use explicit AC01 contract");
        Console.WriteLine("PASS AC01 baseline: 1786 trusted originals, 1788 deterministic composition files, exact unaffected bytes, ownership and read-only prerequisite diagnostics. No runtime/SQL acceptance claim.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
    }

    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "AC01.Tests";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
