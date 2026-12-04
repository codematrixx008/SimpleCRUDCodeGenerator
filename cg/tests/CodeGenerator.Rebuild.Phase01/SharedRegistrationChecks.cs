using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

// Native fixture uses actual composer and actual AR02 files in a disposable target.
// No SQL, ownership adoption or Apply. Never modifies the embedded reference.
internal static class SharedRegistrationChecks
{
    public static async Task Run(string server, ModuleCodeGenerator engine, GenerationMetadata model,
        IReadOnlyList<GeneratedFile> moduleFiles, WorkspaceContext workspace, WorkspaceSourceReader sources)
    {
        var baseline = Path.Combine(server, "..", "BaseProject");
        var target = Path.Combine(workspace.RootPath, "registration-host");
        Directory.CreateDirectory(target);
        foreach (var source in Directory.EnumerateFiles(baseline, "*", SearchOption.AllDirectories))
        {
            var dest = Path.Combine(target, Path.GetRelativePath(baseline, source));
            Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
            File.Copy(source, dest);
        }
        workspace = workspace with { RootPath = target };
        string Read(string p) => File.ReadAllText(Path.Combine(target, p));
        Dictionary<string,string> Hashes() => Directory.EnumerateFiles(target,"*",SearchOption.AllDirectories)
            .ToDictionary(p => Path.GetRelativePath(target,p), p => WorkspaceSourceReader.Hash(File.ReadAllBytes(p)));
        var before = Hashes();
        var originalMenu = Read(SharedRegistrationComposer.Sidebar);
        var originalGrid = Read(SharedRegistrationComposer.GridRuntime);
        var originalTypes = Read(SharedRegistrationComposer.GridTypes);
        var dep = model with { EntityName = "Department", ModuleKey = "departments", ServerModuleNamespace = "Departments", ParentTabId = 1100, ListTabId = 1101, DetailTabId = 1102, GridId = 1011, PageTitle = "Department", PageLabelKey = "Department" };
        var depFiles = await engine.RenderAsync(dep);
        var existing = SharedRegistrationComposer.Compose(dep, workspace, sources, depFiles, server);
        Require(existing.Files.Single(f => f.RelativePath == SharedRegistrationComposer.Sidebar).Content == originalMenu, "Department sidebar unchanged");
        Require(existing.Files.Single(f => f.RelativePath == SharedRegistrationComposer.GridRuntime).Content == originalGrid, "Department GridId unchanged");
        Require(existing.Files.Single(f => f.RelativePath == SharedRegistrationComposer.Program).Content == Read(SharedRegistrationComposer.Program), "Existing DI unchanged");
        Require(existing.Files.Single(f => f.RelativePath == SharedRegistrationComposer.ModuleAudit).Content == Read(SharedRegistrationComposer.ModuleAudit), "Existing module audit inventory unchanged");
        var added = SharedRegistrationComposer.Compose(model, workspace, sources, moduleFiles, server);
        var repeat = SharedRegistrationComposer.Compose(model, workspace, sources, moduleFiles, server);
        Require(added.Files.SequenceEqual(repeat.Files), "Deterministic shared candidate bytes");
        Require(added.Files.Single(f => f.RelativePath == SharedRegistrationComposer.Sidebar).Content.Contains(model.EntityKey + "Module"), "New sidebar registration");
        Require(added.Files.Single(f => f.RelativePath == SharedRegistrationComposer.GridRuntime).Content.Contains(model.GridKey + ": " + model.GridId), "New registered grid");
        Require(added.Files.Single(f => f.RelativePath == SharedRegistrationComposer.GridTypes).Content.Contains(model.GridKey + ": " + model.GridId), "Paired declarations");
        Require(added.Decisions.Any(d => d.RelativePath == SharedRegistrationComposer.Program && d.Status == "Blocked") && added.Files.All(f => f.RelativePath != SharedRegistrationComposer.Program), "Incomplete SQL metadata blocks DI candidate");
        // Complete scalar metadata permits an additive DI candidate, never an Apply.
        var ready = model with { Fields = model.Fields.Select(f => f with {
            SqlIsNullable = f.ColumnId != model.PrimaryKeyColumnId, SqlIsIdentity = f.ColumnId == model.PrimaryKeyColumnId,
            SqlIsComputed = false, SqlIsRowVersion = false,
            SqlDataType = f.DataType switch { "integer" => "int", "boolean" => "bit", "datetime" => "datetime2", _ => "nvarchar" }
        }).ToArray() };
        var readyFiles = await engine.RenderAsync(ready);
        var readyShared = SharedRegistrationComposer.Compose(ready, workspace, sources, readyFiles, server);
        Require(readyShared.Files.Any(f => f.RelativePath == SharedRegistrationComposer.Program && f.Content.Contains("I" + model.EntityName + "Repository") && f.Content.Contains("AddScoped<IWriteExecutor>")), "Complete standard metadata permits AR02 DI preview");
        var auditPath = Path.Combine(target, SharedRegistrationComposer.ModuleAudit);
        if (File.Exists(auditPath))
        {
            var auditBytes = File.ReadAllBytes(auditPath);
            var originalAudit = Read(SharedRegistrationComposer.ModuleAudit);
            var candidateAudit = readyShared.Files.Single(f => f.RelativePath == SharedRegistrationComposer.ModuleAudit).Content;
            Require(candidateAudit.Replace("assert.equal(primaryCount, 16);", "assert.equal(primaryCount, 15);", StringComparison.Ordinal) == originalAudit && candidateAudit != originalAudit, "New module advances exact inventory without changing structural assertions");
            var generatedMenu = readyShared.Files.Single(f => f.RelativePath == SharedRegistrationComposer.Sidebar).Content;
            Require(SharedRegistrationComposer.ComposeModuleAudit(candidateAudit, generatedMenu, generatedMenu) == candidateAudit, "Module audit inventory is idempotent");
            Reject(() => SharedRegistrationComposer.ComposeModuleAudit(originalAudit.Replace("assert.equal(primaryCount, 15);", "// missing inventory anchor", StringComparison.Ordinal), originalMenu, generatedMenu));
            File.Delete(auditPath);
            try
            {
                var missingAudit = SharedRegistrationComposer.Compose(ready, workspace, sources, readyFiles, server);
                Require(missingAudit.Decisions.Any(d => d.RelativePath == SharedRegistrationComposer.ModuleAudit && d.Status == "Review") && missingAudit.Files.All(f => f.RelativePath != SharedRegistrationComposer.ModuleAudit), "Missing module audit reported without inventing tooling");
            }
            finally { File.WriteAllBytes(auditPath, auditBytes); }
        }
        else Require(readyShared.Decisions.Any(d => d.RelativePath == SharedRegistrationComposer.ModuleAudit && d.Status == "Review"), "Missing module audit reported");
        var compare = WorkspaceModelPreview.Compare(workspace, sources, moduleFiles.Concat(added.Files).ToArray());
        Require(compare.Any(c => c.RelativePath == SharedRegistrationComposer.Sidebar && c.Status == "Modified"), "Shared diff in same tree");
        Require(before.OrderBy(x=>x.Key).SequenceEqual(Hashes().OrderBy(x=>x.Key)), "Composer did not write target");
        var menu = SharedRegistrationComposer.ComposeMenu(originalMenu, model with { ShowInMenu = false });
        Require(!menu.Existing && menu.Content.Contains("visible: false"), "Hidden menu still registers module");
        Require(SharedRegistrationComposer.ComposeMenu(menu.Content, model with { ShowInMenu = false }).Content == menu.Content, "Idempotent existing region");
        var second = model with { EntityName = "SecondProbe", ModuleKey = "secondProbe", GridId = model.GridId + 10000 };
        Require(SharedRegistrationComposer.ComposeMenu(menu.Content, second).Content.Contains(model.EntityKey + "Module"), "Second module preserves first registration");
        Reject(() => SharedRegistrationComposer.ComposeMenu(originalMenu.Replace("export interface RelatedModulePlacement", "// missing import anchor"), model));
        Reject(() => SharedRegistrationComposer.ComposeMenu(menu.Content.Replace("// </gmg:" + model.ModuleKey + ":menu>", "// malformed"), model));
        Reject(() => SharedRegistrationComposer.ComposeMenu(originalMenu.Replace("module: departmentModule", "module: " + model.EntityKey + "Module"), model));
        var pair = SharedRegistrationComposer.ComposeGridPair(originalGrid, originalTypes, model.GridKey, model.GridId);
        Require(SharedRegistrationComposer.ComposeGridPair(pair.Runtime, pair.Types, model.GridKey, model.GridId) == pair, "Grid pair idempotence");
        var next = SharedRegistrationComposer.ComposeGridPair(pair.Runtime, pair.Types, second.GridKey, second.GridId);
        Require(next.Runtime.Contains(model.GridKey + ": " + model.GridId), "Second grid preserves first");
        Reject(() => SharedRegistrationComposer.ComposeGridPair(originalGrid, originalTypes, model.GridKey, 1011));
        Reject(() => SharedRegistrationComposer.ComposeGridPair(originalGrid, originalTypes, "departmentList", model.GridId));
        Reject(() => SharedRegistrationComposer.ComposeGridPair(originalGrid, originalTypes.Replace("departmentList: 1011", "departmentList: 9999"), model.GridKey, model.GridId));
        Require(SharedRegistrationComposer.ComposeGridPair(originalGrid.Replace("\n", "\r\n"), originalTypes.Replace("\n", "\r\n"), model.GridKey, model.GridId).Runtime.Replace("\r\n", "").IndexOf('\n') < 0, "CRLF preserved");
        // An actual host collision blocks registration without modifying any host bytes.
        var collision = Path.Combine(target, "client/src/modules/conflictProbe/ids.ts");
        Directory.CreateDirectory(Path.GetDirectoryName(collision)!);
        File.WriteAllText(collision, "export const IDS = { occupied: " + model.ParentTabId + ", };\n");
        var blocked = SharedRegistrationComposer.Compose(model, workspace, sources, moduleFiles, server);
        Require(blocked.Decisions.Any(d => d.Status == "Conflict") && blocked.Files.Length == 0, "Host tab collision blocks composition");
        Console.WriteLine("PASS native shared registration fixture: " + model.EntityName);
    }
    static void Require(bool condition, string message) { if (!condition) throw new InvalidOperationException("Shared registration assertion: " + message); }
    static void Reject(Action run) { try { run(); } catch (InvalidOperationException) { return; } throw new InvalidOperationException("Expected registration rejection."); }
}
