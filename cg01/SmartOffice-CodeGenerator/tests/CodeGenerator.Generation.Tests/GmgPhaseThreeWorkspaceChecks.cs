using System.Text.Json;
using System.IO.Compression;
using CodeGenerator.Api.Output.Writers;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Services;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Validators;
using CodeGenerator.Api.Templating;

// Committed-shaped fixture test. Invokes the actual resolvers, planner and core render services,
// not SQL or a mock renderer. The full module and native target acceptance are separate gates.
using CodeGenerator.Api.Projects;
using Microsoft.Extensions.Configuration;

internal static class GmgPhaseThreeWorkspaceChecks
{
    private static int _checks;
    private static void Require(bool condition, string message)
    {
        if (!condition) throw new Exception(message);
        _checks++;
        Console.WriteLine("PASS Phase03: " + message);
    }
    private static async Task Reject(Func<Task> action, string code)
    {
        try { await action(); }
        catch (WorkspaceException ex) when (ex.Code == code) { Require(true, code); return; }
        catch (GenerationException ex) when (ex.Code == code) { Require(true, code); return; }
        throw new Exception("Expected " + code);
    }
    private static ProjectGenerationService Production(string root)
    {
        var server = Path.Combine(root, "Server");
        var templates = new TemplateRepository(server);
        var engine = new ScribanTemplateEngine(templates);
        var baseline = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        var targets = new TargetContractProvider(server);
        var registrations = new ReactListTargetProvider(server);
        var planner = new GenerationPlanner(server, registrations, targets, templates);
        var schemas = new FormSchemaResolver(targets, new FormFieldResolver());
        var schemaValidator = new FormSchemaValidator();
        var forms = new FormTsxResolver(schemas, schemaValidator, new FormTsxTargetProvider(server));
        var modelTargets = new TypeScriptModelTargetProvider(server);
        var models = new TypeScriptModelResolver(modelTargets);
        var physicalTargets = new SqlPhysicalContractProvider(server);
        var sqlService = new SqlGenerationService(new SqlGenerationResolver(registrations, models, physicalTargets), new SqlGenerationRenderer(engine), baseline);
        var additional = new ModuleArtifactService(new ReviewedArtifactCatalog(new TestEnvironment(server), registrations),
            new ReviewedModuleRenderer(engine), engine, baseline, new ModuleFieldContractResolver(modelTargets, models),
            registrations, modelTargets, physicalTargets);
        var lists = new ReactListResolver(registrations);
        var details = new ReactDetailResolver(models, registrations);
        var detailService = new ReactDetailGenerationService(new ReactDetailRenderer(engine), engine, baseline);
        var schemaService = new GenerationService(null!, schemas, schemaValidator, new FormSchemaRenderer(engine, baseline), engine, baseline, new GeneratedSourceValidator());
        var formService = new FormTsxGenerationService(null!, forms, new FormTsxRenderer(engine), engine, baseline);
        var modelService = new TypeScriptModelGenerationService(new TypeScriptModelRenderer(engine), engine, baseline);
        var listService = new ReactListGenerationService(new ReactListRenderer(engine), engine, baseline);

        return new ProjectGenerationService(null!, planner, registrations, schemas, schemaValidator,
            forms, models, lists, details, schemaService, formService, modelService, listService, detailService,
            baseline, additional, sqlService, null!, targets, new TestEnvironment(server));
    }
    private static ModuleMetadataSnapshot Fixture(string name, string module, int tableId, int pageId, int gridId)
    {
        var fixture = GmgPhaseOneChecks.Build(name, module, tableId, pageId, gridId);
        using var settings = JsonDocument.Parse("{\"LayoutUnits\":12}");
        using var empty = JsonDocument.Parse("{}");
        var document = fixture.Layout.Document with {
            AppLayoutMappings = fixture.Layout.Document.AppLayoutMappings.Select(row => row with { ClientKey = $"fixture-{row.LayoutID}" }).ToArray(),
            AppLayoutProperties = fixture.Layout.Document.AppLayoutMappings.Select(row => new DesignerLayoutProperty(row.LayoutID,
                row.LayoutID == 1 ? settings.RootElement.Clone() : empty.RootElement.Clone())).ToArray()
        };
        var key = fixture.PhysicalColumns.Single(c => c.PrimaryKey);
        key.IdentitySeed = "1"; key.IdentityIncrement = "1";
        return fixture with { Layout = fixture.Layout with { Document = document }, Ddl = new(true, [new("PK_" + name, key.Name, true, true)]) };
    }

    public static void RunGridIdentityChecks(string root)
    {
        var fixture = Fixture("Designation", "designation", 9100, 1100, 1401);
        var production = Production(root);
        var request = new GenerationRequest(1100, 110001, "fresh-fixture-revision");
        var artifact = production.RenderGridSchemaPreview(fixture, request);
        Require(artifact.RelativePath == "review/designation/grid-1401.schema.json", "Grid review follows committed module identity on a reused Page number");
        using var document = JsonDocument.Parse(artifact.Content);
        Require(document.RootElement.GetProperty("AppGrids")[0].GetProperty("GridID").GetInt32() == 1401,
            "Grid review retains the committed GridId");
        try { production.RenderGridSchemaPreview(fixture, request with { ExpectedRevision = "stale" }); throw new Exception("Expected stale Grid review rejection"); }
        catch (GenerationException error) when (error.Code == "STALE_REVISION") { Require(true, "Grid review preserves revision guard"); }
        try { production.RenderGridSchemaPreview(fixture, request with { ChildTabId = 110002 }); throw new Exception("Expected wrong-tab rejection"); }
        catch (GenerationException error) when (error.Code == "GRID_REVIEW_SCOPE") { Require(true, "Grid review preserves saved List tab scope"); }
        Console.WriteLine($"PASS {_checks} current Grid review identity/scope cases.");
    }

    public static async Task RunAuditUpgradeAsync(string root, string output)
    {
        var environment = new TestEnvironment(Path.Combine(root, "Server"));
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
            ["Workspaces:ApprovedRoots:0"] = output,
            ["Workspaces:RegistrationDirectory"] = Path.Combine(output, "audit-upgrade-registrations")
        }).Build();
        var paths = new WorkspacePathValidator(configuration, environment);
        var manifests = new WorkspaceManifestStore(paths);
        var workspaces = new WorkspaceService(new WorkspaceStore(environment, configuration), paths, manifests);
        var target = Path.Combine(output, "target");
        var workspace = workspaces.Register(new("C14 audit upgrade", target, "Existing", WorkspaceTargetContract.Ac01));
        var reader = new WorkspaceSourceReader(paths);
        var snapshots = new GeneratedSnapshotStore(paths);
        var production = new WorkspaceGenerationSource(Production(root), configuration, new ProjectSkeletonProvider(environment), null!, reader, manifests, snapshots);
        var fixture = Fixture("Designation", "designation", 9100, 2501, 1401);
        fixture.PhysicalColumns.Single(column => column.Name == "Name").MaxLength = 156;
        var source = new FixtureSource(production, new() { ["designation"] = fixture });
        var cache = new WorkspacePreviewCache();
        var validator = new WorkspaceSourceValidator(environment);
        var previews = new WorkspacePreviewService(workspaces, source, reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
        var journals = new WorkspaceTransactionJournal(paths);
        var backups = new WorkspaceBackupService(paths, journals);
        var executor = new WorkspaceTransactionExecutor(journals);
        var apply = new WorkspaceChangeApplyService(workspaces, new WorkspaceLockManager(environment), cache, previews, manifests, snapshots, paths, validator, journals, backups, executor);
        var request = new WorkspacePreviewRequest(workspace.WorkspaceId, workspace.Revision,
            new([new("designation", 2501, "fresh-fixture-revision")], ["ReactModule", "CSharpModule", "SqlModule"], IncludeRelocationDependencies: false));
        var review = await previews.PreviewAsync(request, default);
        var changed = review.Changes.Where(change => change.Status != "Unchanged").ToArray();
        var auditPaths = new[] { "scripts/check-module-structure.mjs", GeneratedRepositoryAudit.RelativePath };
        Require(changed.Length is > 0 and <= 2 && changed.All(change => auditPaths.Contains(change.RelativePath)), "audit revision updates only the reviewed audit sources");
        var receipt = await apply.ApplyAsync(Approve(review), default);
        Require(receipt.Updated == changed.Length, "audit update uses existing Apply/journal/backup lifecycle");
        var same = await previews.PreviewAsync(request, default);
        Require(same.Changes.All(change => change.Status == "Unchanged"), "updated audit regeneration is a no-op");
        var path = Path.Combine(target, "scripts/check-module-structure.mjs");
        var bytes = File.ReadAllBytes(path);
        try {
            File.AppendAllText(path, "\n// authored change\n");
            await Reject(() => previews.PreviewAsync(request, default), "INTEGRATION_AUDIT_EDITED");
        } finally { File.WriteAllBytes(path, bytes); }
        path = Path.Combine(target, GeneratedRepositoryAudit.RelativePath);
        bytes = File.ReadAllBytes(path);
        try {
            File.AppendAllText(path, "\n// authored repository audit change\n");
            await Reject(() => previews.PreviewAsync(request, default), "INTEGRATION_REPOSITORY_AUDIT_EDITED");
        } finally { File.WriteAllBytes(path, bytes); }
        Console.WriteLine($"PASS focused audit upgrade: {_checks} assertions; unrelated source preserved.");
    }

    public static async Task RunPairedFormAsync(string root, string output)
    {
        if (Directory.Exists(output)) throw new ArgumentException("Paired form evidence destination must be fresh.");
        var fixture = Fixture("Geometry", "geometry", 9500, 2505, 1405);
        var descriptionId = fixture.Table.PrimaryKeyColumnId + 3;
        var verticalId = descriptionId + 1;
        var columns = fixture.Layout.Columns.Concat(new[] {
            new AppColumn { TableId = 9500, ColumnId = descriptionId, ColumnName = "Description", FieldName = "description",
                ColumnHeader = "Description", DataType = "text", ControlType = "TXA" },
            new AppColumn { TableId = 9500, ColumnId = verticalId, ColumnName = "VerticalNotes", FieldName = "verticalNotes",
                ColumnHeader = "Vertical notes", DataType = "text", ControlType = "TXT", ControlSettingsJson = "{\"Layout\":\"vertical\"}" }
        }).ToArray();
        var document = fixture.Layout.Document;
        var mappings = document.AppLayoutMappings.Where(row => row.LayoutID != 8).Select(row => row.LayoutID switch {
            7 => row with { ColSpan = 12, RowSpan = 3 },
            10 => row with { ParentLayoutID = 7, ColumnNo = 7, PositionIndex = 1 },
            _ => row
        }).Concat(new[] {
            new DesignerLayout(11, "Control", 7, null, null, null, descriptionId, 2, 2, 1, 1, 12) { ClientKey = "fixture-11" },
            new DesignerLayout(12, "Control", 7, null, null, null, verticalId, 3, 3, 1, 1, 12) { ClientKey = "fixture-12" }
        }).ToArray();
        fixture = fixture with {
            Layout = fixture.Layout with { Columns = columns, Document = document with {
                AppSections = document.AppSections.Where(section => section.SectionID == 501).ToArray(),
                AppColumns = new(columns.Select(column => new DesignerColumn(column.ColumnId, column.TableId)).ToArray()),
                AppLayoutMappings = mappings
            } },
            PhysicalColumns = fixture.PhysicalColumns.Concat(new[] {
                new PhysicalColumnMetadata { Name = "Description", SqlType = "nvarchar", MaxLength = 500, Nullable = true },
                new PhysicalColumnMetadata { Name = "VerticalNotes", SqlType = "nvarchar", MaxLength = 200, Nullable = true }
            }).ToArray()
        };
        var request = new ProjectGenerationRequest([new("geometry", 2505, "fresh-fixture-revision")],
            ["ReactModule", "CSharpModule"], IncludeRelocationDependencies: false);
        var rendered = await Production(root).ExecuteAsync(request, true, default, null, committedFixture: fixture);
        foreach (var artifact in rendered.Artifacts.Where(artifact => artifact.RelativePath.StartsWith("client/", StringComparison.Ordinal)))
        {
            var path = Path.Combine(output, artifact.RelativePath);
            Directory.CreateDirectory(Path.GetDirectoryName(path)!);
            File.WriteAllText(path, artifact.Content);
        }
        File.WriteAllText(Path.Combine(output, "metadata.json"), JsonSerializer.Serialize(fixture, new JsonSerializerOptions { WriteIndented = true }));
        Console.WriteLine("PASS actual production metadata → paired/whole-row/explicit vertical form generation. Browser geometry remains separate.");
    }

    public static async Task RunAsync(string root, string? output)
    {
        var temporary = output ?? Path.Combine(Path.GetTempPath(), "gmg-phase3-" + Guid.NewGuid().ToString("N"));
        if (Directory.Exists(temporary)) throw new Exception("Phase03 test destination must be fresh");
        Directory.CreateDirectory(temporary);
        try
        {
            var environment = new TestEnvironment(Path.Combine(root, "Server"));
            var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
                ["Workspaces:ApprovedRoots:0"] = temporary,
                ["Workspaces:RegistrationDirectory"] = Path.Combine(temporary, "registrations")
            }).Build();
            var paths = new WorkspacePathValidator(configuration, environment);
            var manifests = new WorkspaceManifestStore(paths);
            var workspaces = new WorkspaceService(new WorkspaceStore(environment, configuration), paths, manifests);
            var reader = new WorkspaceSourceReader(paths);
            var snapshots = new GeneratedSnapshotStore(paths);
            var provider = new ProjectSkeletonProvider(environment);
            var realSource = new WorkspaceGenerationSource(Production(root), configuration, provider, null!, reader, manifests, snapshots);
            var fixtures = new Dictionary<string, ModuleMetadataSnapshot> {
                ["designation"] = Fixture("Designation", "designation", 9100, 2501, 1401),
                ["grade"] = Fixture("Grade", "grade", 9200, 2502, 1402)
            };
            var source = new FixtureSource(realSource, fixtures);
            var cache = new WorkspacePreviewCache();
            var validator = new CodeGenerator.Api.Output.Validators.WorkspaceSourceValidator(environment);
            var previews = new WorkspacePreviewService(workspaces, source, reader, manifests, snapshots, new ThreeWayComparisonService(), cache, validator);
            var journals = new WorkspaceTransactionJournal(paths);
            var backups = new WorkspaceBackupService(paths, journals);
            var executor = new WorkspaceTransactionExecutor(journals);
            var locks = new WorkspaceLockManager(environment);
            var apply = new WorkspaceChangeApplyService(workspaces, locks, cache, previews, manifests, snapshots, paths, validator, journals, backups, executor);
            var rollback = new WorkspaceRollbackService(workspaces, locks, journals, backups, executor);
            var target = Path.Combine(temporary, "target");
            var workspace = workspaces.Register(new("Phase03 disposable HRMS", target, "New", WorkspaceTargetContract.Ac01));
            var initialize = new ProjectGenerationRequest([], [], Scope: "SkeletonOnly");
            var boot = await previews.PreviewAsync(new(workspace.WorkspaceId, workspace.Revision, initialize), default);
            var bootReceipt = await apply.ApplyAsync(Approve(boot), default);
            workspace = workspaces.Get(workspace.WorkspaceId);
            Require(workspace.Mode == "Existing" && bootReceipt.Created > 1000, "existing Base-copy initialization reused");
            var baseFiles = Directory.EnumerateFiles(target, "*", SearchOption.AllDirectories)
                .Where(p => !p.Contains(Path.DirectorySeparatorChar + ".codegen" + Path.DirectorySeparatorChar))
                .ToDictionary(p => Path.GetRelativePath(target, p).Replace('\\', '/'), File.ReadAllBytes);
            var customPath = Path.Combine(target, "client/src/custom-developer.ts");
            File.WriteAllText(customPath, "export const customDeveloperValue = 42;\n");
            var sidebar = Path.Combine(target, StandardModuleWorkspaceIntegration.SharedPaths[0]);
            File.AppendAllText(sidebar, "\n// existing developer menu note\n");
            WorkspacePreviewRequest Request(string key) => new(workspace.WorkspaceId, workspace.Revision,
                new([new(key, fixtures[key].Layout.Document.AppPages[0].PageID, "fresh-fixture-revision")],
                    ["ReactModule", "CSharpModule", "SqlModule"], IncludeRelocationDependencies: false));
            var designationRequest = Request("designation");
            var first = await previews.PreviewAsync(designationRequest, default);
            Require(first.Changes.Count == 37 && first.Diagnostics.All(d => d.Severity != "error"), "23 source + two canonical SQL + twelve reviewed composition patches");
            Require(first.Changes.Count(c => c.Status == "Update") == 12, "only twelve reviewed application/SQL composition files updated");
            Require(first.Changes.Where(c => !c.RelativePath.StartsWith("database/")).All(c => c.RequiredChangeIds!.Length >= 23), "cohesive changed module dependencies");
            await Reject(() => apply.ApplyAsync(Approve(first) with { SelectedChangeIds = [first.Changes[0].ChangeId] }, default), "DEPENDENCY_SELECTION");
            await Reject(() => previews.ResolveAsync(new(workspace.WorkspaceId, first.PreviewId, first.Fingerprint,
                new(first.Changes.Single(c => c.RelativePath == StandardModuleWorkspaceIntegration.SharedPaths[0]).ChangeId, "ReviewedMerge", "// arbitrary host")), default), "INTEGRATION_MERGE");
            File.AppendAllText(sidebar, "// target changed since comparison\n");
            await Reject(() => apply.ApplyAsync(Approve(first), default), "STALE_PLAN");
            first = await previews.PreviewAsync(designationRequest, default);
            var firstApproval = Approve(first);
            var installed = await apply.ApplyAsync(firstApproval, default);
            Require(await apply.ApplyAsync(firstApproval, default) == installed, "Apply replay returns same receipt");
            var journal = journals.Read(workspace, installed.TransactionId)!;
            Require(journal.Scope == "GMG" && journal.Operations.Where(o => o.BackupName is not null)
                .All(o => o.BackupName == "before/" + o.RelativePath), "hierarchy backup before copying in existing journal");
            Require(File.ReadAllText(sidebar).Contains("existing developer menu note") && File.ReadAllText(sidebar).Contains("target changed since comparison"), "authored host text preserved exactly outside regions");
            Require(manifests.Read(workspace).Artifacts.Values.Any(a => a.Ownership == "BaseCopy") &&
                manifests.Read(workspace).Artifacts.Values.Any(a => a.Ownership == "Generated"), "BaseCopy and generated ownership coexist");
            var same = await previews.PreviewAsync(designationRequest, default);
            Require(same.Changes.All(c => c.Status == "Unchanged"), "identical metadata regeneration is a no-op");
            var gradeRequest = Request("grade");
            var second = await previews.PreviewAsync(gradeRequest, default);
            var secondReceipt = await apply.ApplyAsync(Approve(second), default);
            Require(File.ReadAllText(sidebar).Contains("designationModule") && File.ReadAllText(sidebar).Contains("gradeModule"), "second module preserves first module registration");
            same = await previews.PreviewAsync(designationRequest, default);
            Require(same.Changes.All(c => c.Status == "Unchanged"), "first module remains deterministic after second install");
            // Host drift inside an owned managed region must never silently overwrite developer changes.
            var hostBefore = File.ReadAllText(sidebar);
            File.WriteAllText(sidebar, hostBefore.Replace("label: \"Designation\"", "label: \"Developer custom label\""));
            await Reject(() => previews.PreviewAsync(designationRequest, default), "INTEGRATION_REGION_EDITED");
            File.WriteAllText(sidebar, hostBefore);
            var model = same.Changes.Single(c => c.ArtifactId == "designation.TypeScriptModel");
            var modelPath = Path.Combine(target, model.RelativePath);
            var modelBefore = File.ReadAllBytes(modelPath);
            File.AppendAllText(modelPath, "// developer customization\n");
            var custom = await previews.PreviewAsync(designationRequest, default);
            Require(custom.Changes.Single(c => c.RelativePath == model.RelativePath).Status == "PreserveDeveloperChange", "module developer-only edit preserved");
            // A physical contract change is rejected by an already captured plan, then regenerated through the same engine.
            var column = fixtures["designation"].PhysicalColumns.Single(c => c.Name == "Name");
            column.MaxLength = 158;
            await Reject(() => apply.ApplyAsync(Approve(custom), default), "STALE_PLAN");
            var revised = await previews.PreviewAsync(designationRequest, default);
            Require(revised.Changes.Any(c => c.Status is "Update" or "Merge" or "Conflict"), "physical metadata regenerates applicable artifacts");
            // Restore deliberate custom edit for a clean update; separate conflict policy is tested below.
            File.WriteAllBytes(modelPath, modelBefore);
            revised = await previews.PreviewAsync(designationRequest, default);
            var updated = await apply.ApplyAsync(Approve(revised), default);
            Require(File.ReadAllText(Path.Combine(target, "server/ptsOffice.Api/Modules/Designation/Models/Requests/DesignationRequests.cs")).Contains("79"), "actual request annotations regenerated from physical column");
            var undo = await rollback.PreviewAsync(workspace.WorkspaceId, updated.TransactionId, default);
            Require(undo.SupportsSelection && undo.Paths.All(p => !p.StartsWith(".codegen/")), "source file/folder rollback selection without exposing state paths");
            var restore = new WorkspaceRollbackRequest(updated.TransactionId, undo.Fingerprint, Guid.NewGuid().ToString("N"));
            var restored = await rollback.ApplyAsync(workspace.WorkspaceId, restore, default);
            Require(await rollback.ApplyAsync(workspace.WorkspaceId, restore, default) == restored, "rollback receipt is idempotent");
            Require(manifests.Read(workspace).Artifacts.Values.Any(a => a.RelativePath.Contains("/grade/")), "rollback retains other module ownership");
            column.MaxLength = 160;
            // Per-file rollback removes only the selected newly-created source, and only its ownership.
            var gradeUndo = await rollback.PreviewAsync(workspace.WorkspaceId, secondReceipt.TransactionId, default);
            var gradeModel = second.Changes.Single(c => c.ArtifactId == "grade.TypeScriptModel").RelativePath;
            await rollback.ApplyAsync(workspace.WorkspaceId, new(secondReceipt.TransactionId, gradeUndo.Fingerprint, Guid.NewGuid().ToString("N"), [gradeModel]), default);
            Require(!File.Exists(Path.Combine(target, gradeModel)) && File.Exists(modelPath), "selected rollback removes only selected created file");
            Require(manifests.Read(workspace).Artifacts.Values.All(a => a.RelativePath != gradeModel) &&
                manifests.Read(workspace).Artifacts.Values.Any(a => a.RelativePath == model.RelativePath), "selective rollback updates only selected ownership");
            var reinstalled = await previews.PreviewAsync(gradeRequest, default);
            await apply.ApplyAsync(Approve(reinstalled), default);
            // Prior Generator-owned state fixture. The renderer and lifecycle remain the production implementation.
            var priorContracts = new Dictionary<string, byte[]>();
            var priorOwnership = manifests.Read(workspace);
            var priorArtifacts = new Dictionary<string, ManifestArtifact>(priorOwnership.Artifacts, StringComparer.Ordinal);
            foreach (var obsolete in new[] { (Type: "QueriesInterface", Name: "IDesignationQueries.cs"), (Type: "WriteRepositoryInterface", Name: "IDesignationWriteRepository.cs") })
            {
                var relative = "server/ptsOffice.Api/Modules/Designation/Data/" + obsolete.Name;
                var bytes = System.Text.Encoding.UTF8.GetBytes("// Prior owned source fixture\npublic interface " + Path.GetFileNameWithoutExtension(obsolete.Name) + " {}\n");
                File.WriteAllBytes(Path.Combine(target, relative), bytes);
                snapshots.Write(workspace, bytes);
                var hash = WorkspaceSourceReader.Hash(bytes);
                var id = "designation." + obsolete.Type;
                priorArtifacts[id] = new(id, relative, hash, hash, "Generated", "fixture-owned-ancestor");
                priorContracts[relative] = bytes;
            }
            manifests.Write(workspace, priorOwnership with { Artifacts = priorArtifacts });
            var retirement = await previews.PreviewAsync(designationRequest, default);
            Require(retirement.Changes.Count(c => c.Operation == "Retire") == 2, "two unchanged owned contracts proposed for retirement");
            var editedContract = priorContracts.First();
            File.AppendAllText(Path.Combine(target, editedContract.Key), "// developer edit\n");
            await Reject(() => previews.PreviewAsync(designationRequest, default), "RETIREMENT_REVIEW");
            File.WriteAllBytes(Path.Combine(target, editedContract.Key), editedContract.Value);
            retirement = await previews.PreviewAsync(designationRequest, default);
            await Reject(() => apply.ApplyAsync(Approve(retirement) with {
                SelectedChangeIds = [retirement.Changes.First(c => c.Operation == "Retire").ChangeId]
            }, default), "DEPENDENCY_SELECTION");
            var retired = await apply.ApplyAsync(Approve(retirement), default);
            Require(retired.Retired == 2 && priorContracts.Keys.All(path => !File.Exists(Path.Combine(target, path))), "retirement deletes exact owned source and reports count");
            var retireUndo = await rollback.PreviewAsync(workspace.WorkspaceId, retired.TransactionId, default);
            Require(!retireUndo.SupportsSelection, "retirement rollback requires complete contract operation");
            await Reject(() => rollback.ApplyAsync(workspace.WorkspaceId, new(retired.TransactionId, retireUndo.Fingerprint,
                Guid.NewGuid().ToString("N"), [retireUndo.Paths[0]]), default), "ROLLBACK_SELECTION");
            await rollback.ApplyAsync(workspace.WorkspaceId, new(retired.TransactionId, retireUndo.Fingerprint, Guid.NewGuid().ToString("N")), default);
            Require(priorContracts.All(item => File.ReadAllBytes(Path.Combine(target, item.Key)).SequenceEqual(item.Value)), "full rollback restores exact contract bytes");
            Require(manifests.Read(workspace).Artifacts.ContainsKey("designation.QueriesInterface") &&
                manifests.Read(workspace).Artifacts.Keys.Any(id => id.StartsWith("grade.", StringComparison.Ordinal)), "retirement rollback restores selected ownership and preserves another module");
            await apply.ApplyAsync(Approve(await previews.PreviewAsync(designationRequest, default)), default);
            // Rollback refuses later developer edits.
            var latest = await previews.PreviewAsync(designationRequest, default);
            column.MaxLength = 156;
            latest = await previews.PreviewAsync(designationRequest, default);
            var last = await apply.ApplyAsync(Approve(latest), default);
            var lastUndo = await rollback.PreviewAsync(workspace.WorkspaceId, last.TransactionId, default);
            var changed = lastUndo.Paths.First();
            var changedPath = Path.Combine(target, changed);
            var changedBytes = File.ReadAllBytes(changedPath);
            File.AppendAllText(changedPath, "\n// later developer edit\n");
            await Reject(() => rollback.ApplyAsync(workspace.WorkspaceId, new(last.TransactionId, lastUndo.Fingerprint, Guid.NewGuid().ToString("N"), [changed]), default), "ROLLBACK_CONFLICT");
            File.WriteAllBytes(changedPath, changedBytes);
            // Existing executor failure injection demonstrates exact multi-file restoration.
            var crash = backups.Prepare(workspace, Guid.NewGuid().ToString("N"), "failure", [
                new(model.RelativePath, System.Text.Encoding.UTF8.GetBytes("// staged\n"), WorkspaceSourceReader.Hash(File.ReadAllBytes(modelPath))),
                new(gradeModel, System.Text.Encoding.UTF8.GetBytes("// staged second\n"), WorkspaceSourceReader.Hash(File.ReadAllBytes(Path.Combine(target, gradeModel))))], scope: "GMG");
            var beforeCrash = File.ReadAllBytes(modelPath);
            try { executor.Apply(workspace, crash, default, _ => throw new IOException("injected failure")); } catch (IOException) { }
            Require(File.ReadAllBytes(modelPath).SequenceEqual(beforeCrash) && journals.Read(workspace, crash.TransactionId)!.State == "RolledBack", "interrupted Apply restores originals through existing executor");
            foreach (var item in baseFiles.Where(p => !StandardModuleWorkspaceIntegration.IsSharedPath(p.Key)))
                if (!File.ReadAllBytes(Path.Combine(target, item.Key)).SequenceEqual(item.Value)) throw new Exception("Protected Base changed: " + item.Key);
            Require(true, "every disposable Base file outside twelve reviewed composition files unchanged");
            Require(File.ReadAllText(customPath) == "export const customDeveloperValue = 42;\n", "unrelated authored source unchanged");
            File.WriteAllText(Path.Combine(temporary, "results.json"), JsonSerializer.Serialize(new { checks = _checks, target, modules = new[] { "designation", "grade" }, manualIntegrationWiring = false }, new JsonSerializerOptions { WriteIndented = true }));
            Console.WriteLine($"Phase03 native workspace: {_checks} checks passed. Target: {target}");
        }
        finally { if (output is null) Directory.Delete(temporary, true); }
    }

    public static async Task RunGuardsAsync(string root, string output)
    {
        var environment = new TestEnvironment(Path.Combine(root, "Server"));
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?> {
            ["Workspaces:ApprovedRoots:0"] = output,
            ["Workspaces:RegistrationDirectory"] = Path.Combine(output, "guard-registrations")
        }).Build();
        var paths = new WorkspacePathValidator(configuration, environment);
        var manifests = new WorkspaceManifestStore(paths);
        var workspaces = new WorkspaceService(new WorkspaceStore(environment, configuration), paths, manifests);
        var target = Path.Combine(output, "target");
        var workspace = workspaces.Register(new("Phase03 guards", target, "Existing", WorkspaceTargetContract.Ac01));
        var reader = new WorkspaceSourceReader(paths);
        var snapshots = new GeneratedSnapshotStore(paths);
        var source = new WorkspaceGenerationSource(Production(root), configuration, new ProjectSkeletonProvider(environment), null!, reader, manifests, snapshots);
        var fixture = Fixture("Designation", "designation", 9100, 2501, 1401);
        fixture.PhysicalColumns.Single(c => c.Name == "Name").MaxLength = 156;
        var request = new ProjectGenerationRequest([new("designation", 2501, "fresh-fixture-revision")], ["ReactModule", "CSharpModule"], IncludeRelocationDependencies: false) { Workspace = workspace, WorkspaceContract = workspace.TargetContract };
        var overrides = new PathOverrides(new(), new());
        Task<ProjectGenerationResult> Render(ProjectGenerationRequest? changed = null) => source.RenderStandardModuleAsync(changed ?? request, overrides, default, fixture);
        await Reject(() => Render(request with { ArtifactTypes = ["ReactModule"] }), "STANDARD_WORKSPACE_SELECTION");
        await Reject(() => Render(request with { ExpectedPlanFingerprint = "stale" }), "STALE_PLAN");
        await Reject(() => Render(request with { Modules = [new("designation", 2501, "stale-revision")] }), "STALE_REVISION");
        overrides.Modules["designation"] = "client/src/elsewhere";
        await Reject(() => Render(), "STANDARD_RELOCATION_REVIEW");
        overrides.Modules.Clear();
        var sidebar = Path.Combine(target, StandardModuleWorkspaceIntegration.SharedPaths[0]);
        var saved = File.ReadAllBytes(sidebar);
        try
        {
            File.WriteAllText(sidebar, File.ReadAllText(sidebar).Replace("export const sidebarMenu = [", "export const differentMenu = ["));
            // Existing regions still work without insertion anchors; new module insertions must fail closed.
            var freshFixture = Fixture("Rank", "rank", 9300, 2503, 1403);
            var fresh = request with { Modules = [new("rank", 2503, "fresh-fixture-revision")] };
            await Reject(() => source.RenderStandardModuleAsync(fresh, overrides, default, freshFixture), "INTEGRATION_ANCHOR");
        }
        finally { File.WriteAllBytes(sidebar, saved); }
        var grid = Path.Combine(target, StandardModuleWorkspaceIntegration.SharedPaths[1]);
        var gridBytes = File.ReadAllBytes(grid);
        try
        {
            File.AppendAllText(grid, "\nexport const authoredGrid = { occupied: 1401 };\n");
            await Reject(() => Render(), "INTEGRATION_COLLISION");
        }
        finally { File.WriteAllBytes(grid, gridBytes); }
        var collision = Path.Combine(target, "client/src/modules/customCollision/ids.ts");
        Directory.CreateDirectory(Path.GetDirectoryName(collision)!);
        try
        {
            File.WriteAllText(collision, "export const IDS = { custom: 250100 };\n");
            await Reject(() => Render(), "MODULE_ID_OCCUPIED");
        }
        finally { File.Delete(collision); Directory.Delete(Path.GetDirectoryName(collision)!); }
        var authoredModule = Path.Combine(target, "client/src/modules/rank/custom.ts");
        Directory.CreateDirectory(Path.GetDirectoryName(authoredModule)!);
        try
        {
            File.WriteAllText(authoredModule, "export const authored = 1;\n");
            await Reject(() => source.RenderStandardModuleAsync(request with { Modules = [new("rank", 2503, "fresh-fixture-revision")] }, overrides, default,
                Fixture("Rank", "rank", 9300, 2503, 1403)), "MODULE_PATH_OCCUPIED");
        }
        finally { File.Delete(authoredModule); Directory.Delete(Path.GetDirectoryName(authoredModule)!); }
        var result = await Render();
        var zip = new GeneratedProjectZipWriter(new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName)))
            .Create(result, "GeneratedFilesOnly");
        using var archive = new System.IO.Compression.ZipArchive(new MemoryStream(zip));
        Require(result.Artifacts.Count == 31 && archive.Entries.Count >= 31, "workspace Download validates actual patched artifacts in memory");
        // The existing comparison engine must flag overlapping edits, not silently overwrite them.
        var comparison = new ThreeWayComparisonService();
        Require(comparison.Compare("[MaxLength(80)]\n", "[MaxLength(99)]\n", "[MaxLength(79)]\n").Status == "Conflict", "overlapping generated/authored edits stay conflicts");
        var messages = Path.Combine(target, StandardModuleWorkspaceIntegration.SharedPaths[4]);
        var messageBytes = File.ReadAllBytes(messages);
        try {
            var text = File.ReadAllText(messages).Replace("unconfirmed", "author changed outcome", StringComparison.Ordinal);
            File.WriteAllText(messages, text);
            await Reject(() => Render(), "INTEGRATION_MESSAGE_EDITED");
        } finally { File.WriteAllBytes(messages, messageBytes); }
        var audit = Path.Combine(target, "scripts/check-module-structure.mjs");
        var auditBytes = File.ReadAllBytes(audit);
        try {
            File.AppendAllText(audit, "\n// authored audit customization\n");
            await Reject(() => Render(), "INTEGRATION_AUDIT_EDITED");
        } finally { File.WriteAllBytes(audit, auditBytes); }
        var repositoryAudit = Path.Combine(target, GeneratedRepositoryAudit.RelativePath);
        var repositoryAuditBytes = File.ReadAllBytes(repositoryAudit);
        try {
            File.AppendAllText(repositoryAudit, "\n// authored compiled smoke customization\n");
            await Reject(() => Render(), "INTEGRATION_REPOSITORY_AUDIT_EDITED");
        } finally { File.WriteAllBytes(repositoryAudit, repositoryAuditBytes); }
        var sqlRequest = request with { ArtifactTypes = ["ReactModule", "CSharpModule", "SqlModule"] };
        var basePath = Path.Combine(target, "database/Tables/AppLayoutMappings.sql");
        var baseBytes = File.ReadAllBytes(basePath);
        try {
            File.AppendAllText(basePath, "\n-- unauthorized Base edit\n");
            await Reject(() => Render(sqlRequest), "SQL_BASE_PROTECTED");
        } finally { File.WriteAllBytes(basePath, baseBytes); }
        var manifestPath = Path.Combine(target, "database/Utilities/DatabaseManifest.json");
        var manifestBytes = File.ReadAllBytes(manifestPath);
        try {
            var sqlManifest = System.Text.Json.Nodes.JsonNode.Parse(manifestBytes)!;
            var baseEntry = sqlManifest["objects"]!.AsArray().First(item => item!["scope"]!.GetValue<string>() == "Base")!;
            baseEntry["scope"] = "Project"; baseEntry["generatorAction"] = "Generate";
            File.WriteAllText(manifestPath, sqlManifest.ToJsonString());
            await Reject(() => Render(sqlRequest), "SQL_BASE_PROTECTED");
        } finally { File.WriteAllBytes(manifestPath, manifestBytes); }
        var unclassified = Path.Combine(target, "database/Tables/UnclassifiedGuard.sql");
        try {
            File.WriteAllText(unclassified, "CREATE TABLE dbo.UnclassifiedGuard(Id int);\n");
            await Reject(() => Render(sqlRequest), "SQL_UNCLASSIFIED_SOURCE");
        } finally { File.Delete(unclassified); }
        var builder = Path.Combine(target, "scripts/rebuild-combined.mjs");
        var builderBytes = File.ReadAllBytes(builder);
        try {
            File.AppendAllText(builder, "\n// authored tooling change\n");
            await Reject(() => Render(sqlRequest), "SQL_BUILDER_EDITED");
        } finally { File.WriteAllBytes(builder, builderBytes); }
        var combined = Path.Combine(target, "database/Utilities/Combined_Setup.sql");
        var combinedBytes = File.ReadAllBytes(combined);
        try {
            File.AppendAllText(combined, "\n-- authored composition change\n");
            await Reject(() => Render(sqlRequest), "SQL_COMPOSITION_EDITED");
        } finally { File.WriteAllBytes(combined, combinedBytes); }
        var navigation = Path.Combine(target, "database/Verification/NavigationManifest.sql");
        var navigationBytes = File.ReadAllBytes(navigation);
        try {
            File.AppendAllText(navigation, "\n-- authored verification change\n");
            await Reject(() => Render(sqlRequest), "SQL_COMPOSITION_EDITED");
        } finally { File.WriteAllBytes(navigation, navigationBytes); }
        Console.WriteLine($"Phase03 guards: {_checks} checks passed.");
    }

    private static WorkspaceApplyRequest Approve(WorkspaceChangeSet view) => new(view.WorkspaceId, view.PreviewId, view.Fingerprint,
        Guid.NewGuid().ToString("N"), view.Changes.Select(c => c.ChangeId).ToArray(),
        view.Changes.Where(c => c.Status == "Merge").Select(c => new WorkspaceResolution(c.ChangeId, "UseMerged")).ToArray());

    private sealed class FixtureSource(WorkspaceGenerationSource production, Dictionary<string, ModuleMetadataSnapshot> fixtures) : IWorkspaceGenerationSource
    {
        public Task<ProjectGenerationResult> RenderAsync(ProjectGenerationRequest request, PathOverrides overrides, CancellationToken ct) =>
            request.Scope == "SkeletonOnly" ? production.RenderAsync(request, overrides, ct)
                : production.RenderStandardModuleAsync(request, overrides, ct, fixtures[request.Modules.Single().ModuleId]);
    }
    private sealed class TestEnvironment(string root) : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = "Development";
        public string ApplicationName { get; set; } = "GmgPhaseThreeWorkspaceChecks";
        public string ContentRootPath { get; set; } = root;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }
}
