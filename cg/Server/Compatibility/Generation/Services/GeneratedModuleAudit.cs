using System.Text.Json;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Keep the reference audit's checks while admitting registered additive modules.</summary>
internal static class GeneratedModuleAudit
{
    // Exact owner-supplied reference script. This is a trust input, never recomputed from the host.
    private const string ReferenceHash = "b06a66463f4c6dd3265e8b4292668b793d4164f987b813befba3e7e6ac49a43e";
    private const string CountAssertion = "assert.equal(primaryCount, 15);";
    private const string LoopAnchor = "let primaryCount = 0, embeddedCount = 0, tsxCount = 0;";
    private static readonly string[] PrimaryModules =
    [
        "addresses", "appChoices", "appChoicesGroups", "applicationLogs", "cities", "countries",
        "departments", "employee", "myNotifications", "notificationManagement", "phoneNumbers",
        "roles", "skills", "states", "users"
    ];

    internal static string Extend(string current, string? ancestor, string contentRoot)
    {
        var path = Path.Combine(Ac01Baseline.SourceRoot(contentRoot), "scripts/check-module-structure.mjs");
        WorkspacePathValidator.CheckAncestors(path);
        HistoricalResourceGuard.RequireFile(path, "AC01 module audit source");
        var bytes = File.ReadAllBytes(path);
        if (WorkspaceSourceReader.Hash(bytes) != ReferenceHash)
            throw new WorkspaceException("AC01_BASELINE_CHANGED", "AC01 trusted module audit differs.");
        var reference = WorkspaceSourceReader.Decode(bytes).Text!;
        if (ancestor is null ? current != reference : current != ancestor)
            throw Changed();

        var inventory = "const referencePrimary = new Set(" + JsonSerializer.Serialize(PrimaryModules) + ");\n" +
            "const observedPrimary = new Set();\n" +
            "const sidebar = read(join(root, '../app/config/sidebarMenu.ts'));\n";
        var checks = """
            for (const name of referencePrimary)
              assert.ok(observedPrimary.has(name), `Missing reference primary module: ${name}`);
            const menuStart = 'export const sidebarMenu = [';
            const menuEnd = '] satisfies readonly SidebarMenuItem[];';
            assert.equal(sidebar.split(menuStart).length, 2, 'Unique application menu start required');
            assert.equal(sidebar.split(menuEnd).length, 2, 'Unique application menu end required');
            assert.ok(sidebar.indexOf(menuEnd) > sidebar.indexOf(menuStart), 'Application menu boundaries required');
            const menu = sidebar.slice(sidebar.indexOf(menuStart), sidebar.indexOf(menuEnd));
            for (const name of observedPrimary) {
              if (referencePrimary.has(name)) continue;
              const imports = [...sidebar.matchAll(/import\s*\{\s*(\w+)\s*\}\s*from\s*['"]\.\.\/\.\.\/modules\/([^/'"]+)\/module['"]/g)]
                .filter(match => match[2] === name);
              assert.equal(imports.length, 1, `${name}: one application module import required`);
              assert.match(menu, new RegExp('\\bmodule\\s*:\\s*' + imports[0][1] + '\\b'), `${name}: application module registration required`);
            }
            """;
        return reference.Replace(LoopAnchor, inventory + LoopAnchor, StringComparison.Ordinal)
            .Replace("  primaryCount++;", "  observedPrimary.add(folder.name);\n  primaryCount++;", StringComparison.Ordinal)
            .Replace(CountAssertion, checks, StringComparison.Ordinal);
    }

    private static WorkspaceException Changed() => new("INTEGRATION_AUDIT_EDITED",
        "Preserve and review authored module audit changes before generation.", 409);
}
