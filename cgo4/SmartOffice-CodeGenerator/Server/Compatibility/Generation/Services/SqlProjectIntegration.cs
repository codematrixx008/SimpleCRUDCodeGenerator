using System.Diagnostics;
using System.Text;
using System.Text.Json.Nodes;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Projects;

namespace CodeGenerator.Api.Generation.Services;

/// <summary>Compose canonical SQL source with the supplied trusted builder. Never connects to a database.</summary>
internal static class SqlProjectIntegration
{
    internal static readonly string[] SharedPaths = [
        "database/Utilities/DatabaseManifest.json", "database/Utilities/Combined_Setup.sql", "database/Utilities/DatabaseObjectCatalog.md",
        "database/Verification/NavigationManifest.sql"
    ];

    internal static async Task<ProjectGenerationResult> ComposeAsync(ProjectGenerationResult module, ResolvedModuleContract contract,
        WorkspaceContext workspace, WorkspaceSourceReader sources, WorkspaceManifest state, string contentRoot, CancellationToken ct)
    {
        if (!WorkspaceTargetContract.IsAc01(workspace.TargetContract)) throw Failure("SQL_TARGET_CONTRACT", "Canonical SQL requires the matching AC01 target.");
        _ = Ac01Baseline.Verify(contentRoot, ct);
        var trustedRoot = Ac01Baseline.SourceRoot(contentRoot);
        var approved = JsonNode.Parse(Ac01DesignerComposition.ReadAcceptedFile(contentRoot, SharedPaths[0]))!.AsObject();
        var captures = new Dictionary<string, string?>(StringComparer.Ordinal);
        byte[] Read(string relative)
        {
            var source = sources.Read(workspace, relative);
            captures[relative] = source.Hash;
            return source.Bytes ?? throw Failure("SQL_SOURCE_MISSING", "Canonical source missing: " + relative);
        }
        var manifest = JsonNode.Parse(Read(SharedPaths[0]))!.AsObject();
        if (manifest["version"]?.GetValue<int>() != 1 || manifest["compatibilityLevel"]?.GetValue<int>() != 150 || manifest["objects"] is not JsonArray objects)
            throw Failure("SQL_MANIFEST_CONTRACT", "Canonical database manifest version or compatibility differs.");
        var entries = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
        foreach (var value in objects)
        {
            if (value is not JsonObject item || item["file"]?.GetValue<string>() is not { } relative || !entries.TryAdd(relative, item))
                throw Failure("SQL_MANIFEST_CONTRACT", "Duplicate or missing SQL object identity.");
            ArtifactFilePolicy.Validate("database/" + relative);
            var scope = item["scope"]?.GetValue<string>();
            var action = scope switch { "Base" => "Reuse", "Integration" => "Extend", "Project" => "Generate", _ => null };
            if (action is null || item["generatorAction"]?.GetValue<string>() != action)
                throw Failure("SQL_MANIFEST_CONTRACT", "Unknown SQL ownership/action: " + relative);
        }
        var expectedBase = approved["objects"]!.AsArray().Select(n => n!.AsObject()).Where(o => o["scope"]!.GetValue<string>() == "Base").ToArray();
        if (entries.Values.Count(o => o["scope"]!.GetValue<string>() == "Base") != expectedBase.Length)
            throw Failure("SQL_BASE_PROTECTED", "Base objects cannot be removed or reclassified.");
        foreach (var expected in expectedBase)
        {
            var relative = expected["file"]!.GetValue<string>();
            var hash = expected["sha256"]!.GetValue<string>();
            if (!entries.TryGetValue(relative, out var actual) || actual["scope"]!.GetValue<string>() != "Base" ||
                actual["sha256"]?.GetValue<string>() != hash || actual["module"]?.GetValue<string>() != expected["module"]!.GetValue<string>() ||
                WorkspaceSourceReader.Hash(Read("database/" + relative)) != hash)
                throw Failure("SQL_BASE_PROTECTED", "Protected Base source/hash differs: " + relative);
        }
        // Unknown SQL must not silently enter the supplied builder's recursive inventory.
        var database = WorkspacePathValidator.ResolveCandidate(workspace.RootPath, "database");
        foreach (var path in Directory.EnumerateFiles(database, "*.sql", SearchOption.AllDirectories))
        {
            WorkspacePathValidator.CheckAncestors(path);
            var relative = Path.GetRelativePath(database, path).Replace('\\', '/');
            if (relative != "Utilities/Combined_Setup.sql" && !entries.ContainsKey(relative))
                throw Failure("SQL_UNCLASSIFIED_SOURCE", "Unclassified SQL source: " + relative);
        }
        var generated = module.Artifacts.Where(a => a.ArtifactType is "SqlTable" or "SqlFreshMetadata").ToArray();
        if (generated.Length != 2) throw Failure("SQL_PROJECT_SELECTION", "Select both canonical module SQL sources.");
        var name = contract.Metadata.Table.TableName;
        var table = "database/Tables/" + name + ".sql";
        var seed = "database/SeedData/900_" + name + "_Metadata.sql";
        foreach (var artifact in generated)
        {
            if (artifact.RelativePath != table && artifact.RelativePath != seed)
                throw Failure("SQL_PROJECT_SELECTION", "Unexpected module SQL path.");
            var relative = artifact.RelativePath["database/".Length..];
            var owner = artifact.RelativePath == table ? name : name + "Metadata";
            if (!artifact.Content.StartsWith("-- Scope  : Project\n-- Module : " + owner + "\n", StringComparison.Ordinal))
                throw Failure("SQL_PROJECT_OWNERSHIP", "Generated SQL header differs from selected module ownership.");
            var current = sources.Read(workspace, artifact.RelativePath);
            captures[artifact.RelativePath] = current.Hash;
            if (entries.TryGetValue(relative, out var prior) &&
                (prior["scope"]!.GetValue<string>() != "Project" || prior["module"]!.GetValue<string>() != owner) ||
                current.Exists && !state.Artifacts.Values.Any(a => a.RelativePath == artifact.RelativePath && a.Ownership == "Generated"))
                throw Failure("SQL_PROJECT_OWNERSHIP", "Existing SQL source is outside selected Generator-owned Project output: " + relative);
            if (prior is null)
            {
                var entry = new JsonObject { ["file"] = relative, ["scope"] = "Project", ["module"] = owner,
                    ["generatorAction"] = "Generate", ["directReferences"] = new JsonArray(name) };
                entries.Add(relative, entry);
            }
        }
        foreach (var relative in SharedPaths)
        {
            _ = Read(relative);
            var currentHash = captures[relative];
            var owner = state.Artifacts.Values.SingleOrDefault(a => a.RelativePath == relative);
            if (owner is null || owner.AppliedHash != currentHash || owner.Ownership is not ("Generated" or "BaseCopy"))
                throw Failure("SQL_COMPOSITION_EDITED", "Preserve and review edited/unowned composition source: " + relative);
        }
        foreach (var script in new[] { "scripts/check-database-manifest.mjs", "scripts/rebuild-combined.mjs" })
            if (!Read(script).SequenceEqual(File.ReadAllBytes(Path.Combine(trustedRoot, script))))
                throw Failure("SQL_BUILDER_EDITED", "Canonical builder requires review before using modified tooling: " + script);
        var temporary = Path.Combine(Path.GetTempPath(), "ac01-sql-source-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(temporary);
        try
        {
            void Stage(string relative, byte[] bytes)
            {
                var path = WorkspacePathValidator.ResolveCandidate(temporary, relative);
                Directory.CreateDirectory(Path.GetDirectoryName(path)!);
                File.WriteAllBytes(path, bytes);
            }
            foreach (var entry in entries.OrderBy(e => e.Key, StringComparer.Ordinal))
            {
                var relative = "database/" + entry.Key;
                var generatedSource = generated.SingleOrDefault(a => a.RelativePath == relative);
                Stage(relative, relative == SharedPaths[3] ? Ac01NavigationVerification.Render(trustedRoot) : generatedSource?.Bytes() ?? Read(relative));
            }
            Stage("database/Utilities/BuildSequence.json", Read("database/Utilities/BuildSequence.json"));
            foreach (var script in new[] { "scripts/check-database-manifest.mjs", "scripts/rebuild-combined.mjs" })
                Stage(script, File.ReadAllBytes(Path.Combine(trustedRoot, script)));
            manifest["objects"] = new JsonArray(entries.OrderBy(e => e.Key, StringComparer.Ordinal).Select(e => (JsonNode)e.Value.DeepClone()).ToArray());
            Stage(SharedPaths[0], Encoding.UTF8.GetBytes(manifest.ToJsonString(WorkspaceStore.Json) + "\n"));
            var start = new ProcessStartInfo("node") { WorkingDirectory = temporary, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true };
            start.ArgumentList.Add("scripts/rebuild-combined.mjs");
            using var process = Process.Start(start) ?? throw Failure("SQL_BUILDER_FAILED", "Cannot start the existing Node SQL builder.");
            using var registration = ct.Register(() => { try { process.Kill(true); } catch (InvalidOperationException) { } });
            var stdout = process.StandardOutput.ReadToEndAsync(ct);
            var stderr = process.StandardError.ReadToEndAsync(ct);
            await process.WaitForExitAsync(ct);
            _ = await stdout;
            var error = await stderr;
            if (process.ExitCode != 0) throw Failure("SQL_BUILDER_FAILED", "Canonical source validation/build failed: " + error[..Math.Min(error.Length, 1500)]);
            var catalog = "# Canonical SQL object catalog\n\nFresh source composition; no SQL executed by Generator.\n\n| File | Ownership | Action |\n|---|---|---|\n" +
                string.Join("\n", entries.OrderBy(e => e.Key, StringComparer.Ordinal).Select(e => $"| {e.Key} | {e.Value["scope"]!.GetValue<string>()} | {e.Value["generatorAction"]!.GetValue<string>()} |")) + "\n";
            Stage(SharedPaths[2], Encoding.UTF8.GetBytes(catalog));
            var output = module.Artifacts.ToList();
            var planned = module.Plan.Artifacts.ToList();
            foreach (var relative in SharedPaths)
            {
                var content = File.ReadAllText(Path.Combine(temporary, relative)).TrimStart('\uFEFF');
                var hash = WorkspaceSourceReader.Hash(Encoding.UTF8.GetBytes(content));
                var id = "shared.SqlComposition." + Path.GetFileNameWithoutExtension(relative);
                planned.Add(new(new ArtifactDescriptor(id, contract.Registration.ModuleKey, StandardModuleWorkspaceIntegration.ArtifactType,
                    relative, relative, null, true, BaselineBacked: false), "Generate", [], [], FileDependencies: captures.Keys.Where(p => p != relative).OrderBy(p => p, StringComparer.Ordinal).ToArray()));
                output.Add(new(StandardModuleWorkspaceIntegration.ArtifactType, relative, content, "AC01-canonical-sql", hash, 0, null, null, module.Plan.Fingerprint, []));
            }
            return new(module.Plan with {
                Artifacts = planned.ToArray(), Fingerprint = GenerationPlanner.Fingerprint(new { module.Plan.Fingerprint,
                    Inputs = captures.OrderBy(p => p.Key, StringComparer.Ordinal), Outputs = output.Select(a => new { a.RelativePath, a.ContentHash }) })
            }, output);
        }
        finally { Directory.Delete(temporary, true); }
    }

    private static WorkspaceException Failure(string code, string message) => new(code, message, 409);
}
