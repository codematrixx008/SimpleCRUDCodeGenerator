using System.Text.Json;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Narrow application-composition edits. Rendering, comparison and writes stay in the existing pipeline.</summary>
internal static class StandardModuleWorkspaceIntegration
{
    internal const string ArtifactType = "StandardModuleIntegration";
    internal const string Scope = "GMG";
    internal static readonly string[] SharedPaths =
    [
        "client/src/app/config/sidebarMenu.ts",
        "client/packages/grid-query-core/src/application-grid-ids.mjs",
        "client/packages/grid-query-core/src/application-grid-ids.d.mts",
        "server/ptsOffice.Api/Program.cs",
        "client/src/app/i18n/locales/en/common.json",
        "client/src/app/i18n/locales/hi/common.json",
        "scripts/check-module-structure.mjs",
        "server/tests/Architecture.RepositoryContracts.Smoke/Program.cs"
    ];

    internal static bool IsSharedPath(string path) => SharedPaths.Contains(path, StringComparer.Ordinal) || SqlProjectIntegration.SharedPaths.Contains(path, StringComparer.Ordinal);
    internal static bool AllowsPath(string path) => IsSharedPath(path) ||
        Regex.IsMatch(path, @"^database/(Tables/[A-Za-z][A-Za-z0-9_]*|SeedData/900_[A-Za-z][A-Za-z0-9_]*_Metadata)\.sql$") ||
        path is ".codegen/project.json" or ".codegen/manifest.json" ||
        Regex.IsMatch(path, @"^(client/src/modules/[A-Za-z][A-Za-z0-9]*/|server/ptsOffice.Api/Modules/[A-Za-z][A-Za-z0-9]*/|database/Review/Modules/[A-Za-z][A-Za-z0-9]*/)[A-Za-z0-9_./-]+$") &&
        !path.Split('/').Any(part => part is "." or "..");

    internal static ProjectGenerationResult Compose(ProjectGenerationResult module, ResolvedModuleContract contract,
        WorkspaceContext workspace, WorkspaceSourceReader sources, WorkspaceManifest manifest, GeneratedSnapshotStore snapshots, string contentRoot)
    {
        var target = contract.Registration;
        var key = target.ModuleKey;
        var lower = char.ToLowerInvariant(target.ModuleName[0]) + target.ModuleName[1..];
        var export = lower + "Module";
        var prefix = "ptsOffice.Api.Modules." + target.ServerModuleNamespace + ".";
        var name = target.ModuleName;
        var modulePaths = module.Artifacts.Where(a => !IsSharedPath(a.RelativePath)).Select(a => a.RelativePath).ToArray();
        var alreadyOwned = manifest.Artifacts.Values.Any(a => a.Ownership == "Generated" && modulePaths.Contains(a.RelativePath));
        foreach (var relative in new[] { $"client/src/modules/{key}", $"server/ptsOffice.Api/Modules/{target.ServerModuleNamespace}" })
        {
            var directory = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, relative);
            WorkspacePathValidator.CheckAncestors(directory);
            if (!alreadyOwned && Directory.Exists(directory) && Directory.EnumerateFileSystemEntries(directory).Any())
                throw Failure("MODULE_PATH_OCCUPIED", "An unowned module directory already exists: " + relative);
        }
        var artifacts = module.Artifacts.ToList();
        var planned = module.Plan.Artifacts.ToList();
        var hostHashes = new Dictionary<string, string?>();
        var hostDependencies = new List<string>();
        // Check the actual host's declared tab identities as well as metadata-side allocation.
        foreach (var file in Directory.EnumerateFiles(Path.Combine(workspace.RootPath, "client/src/modules"), "ids.ts", SearchOption.AllDirectories))
        {
            var relative = Path.GetRelativePath(workspace.RootPath, file).Replace('\\', '/');
            if (relative.StartsWith($"client/src/modules/{key}/", StringComparison.Ordinal)) continue;
            var source = sources.Read(workspace, relative, reference: true);
            hostDependencies.Add(relative);
            hostHashes[relative] = source.Hash;
            if (new[] { target.ParentTabId!.Value, target.ListTabId, target.DetailTabId }.Any(id =>
                    Regex.IsMatch(source.Text!, @":\s*" + id + @"\s*[,}]")))
                throw Failure("MODULE_ID_OCCUPIED", "A target module already declares a selected Tab identity: " + relative);
        }
        for (var index = 0; index < SharedPaths.Length; index++)
        {
            var path = SharedPaths[index];
            var source = sources.Read(workspace, path);
            if (!source.Exists || source.Text is null) throw Failure("INTEGRATION_HOST", "Required application composition file missing: " + path);
            hostHashes[path] = source.Hash;
            var id = "shared.GmgIntegration" + index;
            var previous = manifest.Artifacts.GetValueOrDefault(id);
            var ancestor = previous is null ? null : WorkspaceSourceReader.Decode(snapshots.Read(workspace, previous.GeneratedHash)).Text;
            var content = source.Text;
            if (index == 0)
            {
                var import = $"import {{ {export} }} from '../../modules/{key}/module';\nimport {{ {target.NavigationIcon} as {lower}NavigationIcon }} from 'lucide-react';";
                var item = $"  {{ key: {JsonSerializer.Serialize(key)}, label: {JsonSerializer.Serialize(target.Title)}, icon: {lower}NavigationIcon, module: {export} }},";
                content = Patch(content, ancestor, key + ":import", import, "export interface RelatedModulePlacement", before: true,
                    outside => outside.Contains($"../../modules/{key}/module", StringComparison.Ordinal) ||
                        Regex.IsMatch(outside, @"import[^;]*\b" + Regex.Escape(export) + @"\b"));
                content = Patch(content, ancestor, key + ":menu", item, "export const sidebarMenu = [", before: false,
                    outside => Regex.IsMatch(outside, "\\bkey\\s*:\\s*['\"]" + Regex.Escape(key) + "['\"]"));
            }
            else if (index is 1 or 2)
            {
                var entry = $"  {target.GridKey}: {target.GridId}" + (index == 1 ? "," : ";");
                content = Patch(content, ancestor, key + ":grid", entry, index == 1
                    ? "export const APPLICATION_GRID_IDS = Object.freeze({" : "export declare const APPLICATION_GRID_IDS: Readonly<{", before: false,
                    outside => Regex.IsMatch(outside, @"\b" + Regex.Escape(target.GridKey) + @"\s*:") ||
                        Regex.IsMatch(outside, @":\s*" + target.GridId + @"\s*[,;}]"));
            }
            else if (index == 3)
            {
                var di = string.Join('\n',
                    $"builder.Services.AddScoped<{prefix}I{name}Repository, {prefix}{name}Repository>();",
                    $"builder.Services.AddScoped<{prefix}I{name}Service, {prefix}{name}Service>();");
                content = Patch(content, ancestor, key + ":di", di, "var app = builder.Build();", before: true,
                    outside => outside.Contains(prefix, StringComparison.Ordinal));
            }
            else if (index is 4 or 5) content = GeneratedOperationMessages.Extend(content, ancestor, index == 4 ? "en" : "hi");
            else if (index == 6) content = GeneratedModuleAudit.Extend(content, ancestor, contentRoot);
            else content = GeneratedRepositoryAudit.Extend(content, ancestor, contentRoot);
            var hash = WorkspaceSourceReader.Hash(System.Text.Encoding.UTF8.GetBytes(content));
            artifacts.Add(new(ArtifactType, path, content, "GMG-Phase03", hash, 0, null, null,
                module.Plan.Fingerprint, []));
            planned.Add(new(new(id, "shared", ArtifactType, path, path, null, true, BaselineBacked: false), "Generate", [], []));
        }
        // Treat the changed non-SQL code as a coherent installation/update; SQL remains independently reviewable.
        var codePaths = artifacts.Where(a => !a.RelativePath.StartsWith("database/", StringComparison.Ordinal)).Select(a => a.RelativePath).ToArray();
        planned = planned.Select(p => p.Action == "Generate" && codePaths.Contains(p.Artifact.RelativePath)
            ? p with { FileDependencies = (p.FileDependencies ?? []).Concat(codePaths.Where(path => path != p.Artifact.RelativePath))
                .Concat(hostDependencies).Distinct(StringComparer.Ordinal).ToArray() } : p).ToList();
        return new(module.Plan with
        {
            Fingerprint = GenerationPlanner.Fingerprint(new { Module = module.Plan.Fingerprint, Host = hostHashes.OrderBy(p => p.Key),
                Composition = artifacts.Where(a => a.ArtifactType == ArtifactType).Select(a => a.ContentHash) }),
            Artifacts = planned,
            Diagnostics = module.Plan.Diagnostics.Where(d => d.Code != "STANDARD_MODULE_SOURCE_REVIEW")
                .Append(new GenerationDiagnostic("WORKSPACE_SOURCE_ONLY", "warning", "Reviewed source changes only. SQL is never executed; compile the target after Apply.")).ToArray()
        }, artifacts);
    }

    private static string Patch(string current, string? ancestor, string region, string body, string anchor, bool before,
        Func<string, bool> collision)
    {
        var newline = current.Contains("\r\n", StringComparison.Ordinal) ? "\r\n" : "\n";
        var begin = "// <gmg:" + region + ">";
        var end = "// </gmg:" + region + ">";
        string? Extract(string text)
        {
            var start = text.IndexOf(begin, StringComparison.Ordinal);
            var finish = text.IndexOf(end, StringComparison.Ordinal);
            if (start < 0 && finish < 0) return null;
            if (start < 0 || finish < start || text.IndexOf(begin, start + begin.Length, StringComparison.Ordinal) >= 0 ||
                text.IndexOf(end, finish + end.Length, StringComparison.Ordinal) >= 0)
                throw Failure("INTEGRATION_REGION", "Malformed integration region: " + region);
            return text[start..(finish + end.Length)];
        }
        var existing = Extract(current);
        var prior = ancestor is null ? null : Extract(ancestor);
        if (existing != prior) throw Failure("INTEGRATION_REGION_EDITED", "Integration region changed outside Generator Apply: " + region);
        var outside = existing is null ? current : current.Replace(existing, "", StringComparison.Ordinal);
        if (collision(outside)) throw Failure("INTEGRATION_COLLISION", "An authored registration already occupies " + region);
        var block = begin + newline + body.Replace("\n", newline) + newline + end;
        if (existing is not null) return current.Replace(existing, block, StringComparison.Ordinal);
        var at = current.IndexOf(anchor, StringComparison.Ordinal);
        if (at < 0 || current.IndexOf(anchor, at + anchor.Length, StringComparison.Ordinal) >= 0)
            throw Failure("INTEGRATION_ANCHOR", "Expected unique application composition anchor: " + anchor);
        return before ? current.Insert(at, block + newline) : current.Insert(at + anchor.Length, newline + block);
    }

    private static WorkspaceException Failure(string code, string detail) => new(code, detail, 409);
}
