using CodeGenerator.Api.Generation.Discovery;
using Microsoft.Extensions.Configuration;
using System.IO.Compression;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Planners;
using CodeGenerator.Api.Generation.Registry;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Output.Models;
using CodeGenerator.Api.Output.Writers;
using CodeGenerator.Api.Templating;

internal static class ProjectPlannerChecks
{
    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var targets = new TargetContractProvider(server);
        var listTargets = new ReactListTargetProvider(server);
        var templates = new TemplateRepository(server);
        var engine = new ScribanTemplateEngine(templates);
        var original = new BaselineSourceReader(Directory.GetFiles(Path.Combine(root, "baseline"), "*.zip").Single());
        var planner = new GenerationPlanner(server, listTargets, targets, templates);
        var schema = new FormSchemaResolver(targets, new FormFieldResolver());
        var validator = new FormSchemaValidator();
        var form = new FormTsxResolver(schema, validator, new FormTsxTargetProvider(server));
        var models = new TypeScriptModelResolver(new TypeScriptModelTargetProvider(server));
        var list = new ReactListResolver(listTargets);
        var detail = new ReactDetailResolver(models, listTargets);
        var prepared = new List<PreparedArtifact>();
        foreach (var key in new[] { "countries", "departments" })
        {
            var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "react-list", key + ".json")))!;
            var page = snapshot.Document.AppPages.Single();
            var detailTab = snapshot.Document.AppTabs.ChildTabs.Single(t => t.TabType == "Detail");
            var listTab = snapshot.Document.AppTabs.ChildTabs.Single(t => t.TabType == "List");
            var request = new GenerationRequest(page.PageID, detailTab.TabID, snapshot.Document.Revisions[page.PageID.ToString()]);
            var fields = schema.Resolve(snapshot, request); validator.Validate(fields);
            prepared.Add(new(key, "TypeScriptModel", models.Resolve(snapshot, request)));
            prepared.Add(new(key, "FormSchema", fields));
            prepared.Add(new(key, "FormTsx", form.Resolve(snapshot, request)));
            prepared.Add(new(key, "ReactList", list.Resolve(snapshot, request with { ChildTabId = listTab.TabID })));
            prepared.Add(new(key, "ReactDetail", detail.Resolve(snapshot, request)));
        }
        PathOverrides Overrides(Dictionary<string, string>? paths = null, Dictionary<string, string>? modules = null) => new(modules ?? new(), paths ?? new());
        WorkspacePlanningChecks.Run(planner, prepared);
        var defaultPlan = planner.Build(prepared, "fixture", Overrides());
        Require(defaultPlan.Artifacts.Count(a => a.Action == "Generate") == 10, "Ten generated artifacts");
        Require(defaultPlan.Fingerprint == planner.Build(prepared.AsEnumerable().Reverse().ToArray(), "fixture", Overrides()).Fingerprint, "Deterministic plan");
        foreach (var a in defaultPlan.Artifacts) original.Read(a.Artifact.OriginalRelativePath);
        ProjectGenerationResult Render(ProjectPlan plan)
        {
            var output = new List<RenderedArtifact>();
            foreach (var a in plan.Artifacts.Where(a => a.Action == "Generate"))
            {
                var p = prepared.Single(p => GenerationPlanner.Id(p.ModuleId, p.ArtifactType) == a.Artifact.ArtifactId);
                var content = p.Model switch
                {
                    TypeScriptModelGenerationModel m => new TypeScriptModelRenderer(engine).Render(m),
                    FormSchemaGenerationModel m => new FormSchemaRenderer(engine, original).Render(m with { PlannedImports = a.Imports }),
                    FormTsxGenerationModel m => new FormTsxRenderer(engine).Render(m with { PlannedImports = a.Imports }),
                    ReactListGenerationModel m => new ReactListRenderer(engine).Render(m with { PlannedImports = a.Imports }),
                    ReactDetailGenerationModel m => new ReactDetailRenderer(engine).Render(m with { PlannedImports = a.Imports }),
                    _ => throw new Exception("Unsupported test artifact")
                };
                var baseline = original.Read(a.Artifact.OriginalRelativePath);
                output.Add(new(p.ArtifactType, a.Artifact.RelativePath, content, engine.Version,
                    Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(content))).ToLowerInvariant(), 0, baseline.Content, baseline.Hash, "fixture", []));
            }
            return new(plan, output.OrderBy(a => a.RelativePath, StringComparer.Ordinal).ToArray());
        }
        var generated = Render(defaultPlan);
        var writer = new GeneratedProjectZipWriter(original);
        var zipped = writer.Create(generated, "GeneratedFilesOnly");
        Require(zipped.SequenceEqual(writer.Create(Render(defaultPlan), "GeneratedFilesOnly")), "Deterministic generated ZIP");
        using (var zip = new ZipArchive(new MemoryStream(zipped), ZipArchiveMode.Read))
        {
            Require(zip.Entries.Count == 11, "Ten files plus manifest");
            foreach (var artifact in generated.Artifacts) Require(zip.GetEntry(artifact.RelativePath) is not null, artifact.RelativePath);
        }
        var complete = writer.Create(generated, "CompleteTargetProject");
        using (var zip = new ZipArchive(new MemoryStream(complete), ZipArchiveMode.Read))
            Require(zip.GetEntry("client/src/modules/countries/hooks/useCountryDetailPage.ts") is not null, "Authored hook retained");
        var outputRoot = Path.Combine(root, "generated", "native-project-planner");
        Directory.CreateDirectory(outputRoot);
        File.WriteAllBytes(Path.Combine(outputRoot, "default.zip"), zipped);
        File.WriteAllText(Path.Combine(outputRoot, "result.json"), JsonSerializer.Serialize(generated, new JsonSerializerOptions(JsonSerializerDefaults.Web)));
        File.WriteAllBytes(Path.Combine(outputRoot, "complete.zip"), complete);
        var moved = planner.Build(prepared, "fixture", Overrides(new()
        {
            ["departments.TypeScriptModel"] = "client/src/modules/departments/types/DepartmentTypes.ts",
            ["departments.ReactDetail"] = "client/src/modules/departments/pages/detail/DepartmentDetail.tsx"
        }, new() { ["countries"] = "client/src/modules/masters/countries" }));
        var movedSchema = moved.Artifacts.Single(a => a.Artifact.ArtifactId == "departments.FormSchema");
        Require(movedSchema.Imports.Any(i => i.Specifier == "../types/DepartmentTypes"), "Moved model import");
        Require(moved.Artifacts.Single(a => a.Artifact.ArtifactId == "departments.ReactDetail").Imports.Any(i => i.Specifier == "../../types/DepartmentTypes"), "Moved consumer import");
        Require(moved.Artifacts.Single(a => a.Artifact.ArtifactId == "countries.ReactList").Imports.Any(i => i.Specifier == "../../../../../packages/grid-query-core/src/application-grid-ids.mjs"), "Module move and mjs");
        Require(moved.Diagnostics.Any(d => d.Message.Contains("departments.DetailHook", StringComparison.Ordinal)), "Authored impact");
        Require(moved.RelocationImports!.Any(r => r.ConsumerPath.EndsWith("useDepartmentDetailPage.ts") && r.OriginalSpecifier == "../model/DepartmentModel" && r.ProposedSpecifier == "../types/DepartmentTypes" && r.Action == "ReviewExistingSource"), "Exact authored import review");
        Require(movedSchema.Artifact.OriginalRelativePath.EndsWith("config/department.schema.ts"), "Original identity retained");
        Require(moved.Fingerprint != defaultPlan.Fingerprint, "Relocation changes fingerprint");
        var movedOutput = Render(moved);
        File.WriteAllBytes(Path.Combine(outputRoot, "relocated.zip"), writer.Create(movedOutput, "GeneratedFilesOnly"));
        Reject(() => writer.Create(movedOutput, "CompleteTargetProject"), "OVERLAY_RELOCATION");
        var safeMove = planner.Build(prepared, "fixture", Overrides(new() { ["departments.FormTsx"] = "client/src/modules/departments/components/DepartmentDetailForm.tsx" }));
        using (var safeZip = new ZipArchive(new MemoryStream(writer.Create(Render(safeMove), "CompleteTargetProject")), ZipArchiveMode.Read))
        {
            Require(safeZip.GetEntry("client/src/modules/departments/form/DepartmentDetailForm.tsx") is null, "Old generated entry omitted only in staged archive");
            Require(safeZip.GetEntry("client/src/modules/departments/components/DepartmentDetailForm.tsx") is not null, "Reviewed relocated form included");
        }
        Reject(() => planner.Build(prepared, "fixture", Overrides(new() { ["departments.TypeScriptModel"] = "client/src/../escape.ts" })), "OUTPUT_PATH");
        Reject(() => planner.Build(prepared, "fixture", Overrides(new() { ["departments.TypeScriptModel"] = "client/src/modules/countries/model/CountryModel.ts" })), "ARTIFACT_COLLISION");
        Reject(() => planner.Build(prepared.Where(p => p.ArtifactType == "FormSchema").ToArray(), "fixture", Overrides(new() { ["departments.TypeScriptModel"] = "client/src/types/DepartmentModel.ts" })), "RELOCATION_DEPENDENCY");
        // Cross-module and namespace checks use synthetic symbols; no new business module is implemented.
        var registry = new ArtifactRegistry(); var symbols = new SymbolRegistry();
        var from = new ArtifactDescriptor("a", "a", "Fixture", "client/src/modules/a/pages/View.tsx", "client/src/modules/a/pages/View.tsx", null, false);
        var to = new ArtifactDescriptor("b", "b", "Fixture", "client/src/modules/b/types/Model.ts", "client/src/modules/b/types/Model.ts", null, false);
        registry.Add(from); registry.Add(to);
        symbols.Add(new("b.Model", "Model", SymbolKind.Type, "b"));
        symbols.Add(new("b.load", "load", SymbolKind.Runtime, "b"));
        var imports = TypeScriptImportResolver.Resolve(from, [new("b.Model", true), new("b.Model", true), new("b.load")], registry, symbols);
        Require(imports.Count == 2 && imports.All(i => i.Specifier == "../../b/types/Model"), "Cross-module, deduplication and type/runtime usage");
        Require(TypeScriptImportResolver.Render(imports).Contains("type Model"), "Mixed import types");
        Require(TypeScriptImportResolver.Resolve(to, [new("b.Model", true)], registry, symbols).Count == 0, "Same-file import omitted");
        Reject(() => TypeScriptImportResolver.Resolve(from, [new("b.Model")], registry, symbols), "SYMBOL_KIND");
        Reject(() => TypeScriptImportResolver.Resolve(from, [new("missing")], registry, symbols), "SYMBOL_MISSING");
        symbols.Add(new("b.Dto", "Dto", SymbolKind.Type, Namespace: "Target.Contracts"));
        Require(CSharpNamespaceResolver.Resolve("Target.Controllers", [new("b.Dto", true)], symbols).Single() == "Target.Contracts", "C# namespace independent of path");
        // Approved aliases and opt-in automatic allocation. Existing fixed-name templates fail closed on collisions.
        symbols.Add(new("a.Model", "LocalModel", SymbolKind.Type, "a"));
        symbols.Add(new("a.load", "load", SymbolKind.Runtime, "a"));
        symbols.Add(new("ext.Model", "Model", SymbolKind.Type, Package: "fixture-types"));
        Reject(() => TypeScriptImportResolver.Resolve(from, [new("b.Model", true), new("ext.Model", true)], registry, symbols), "IMPORT_COLLISION");
        var explicitAlias = TypeScriptImportResolver.Resolve(from, [new("b.Model", true), new("ext.Model", true, "ExternalModel")], registry, symbols);
        Require(TypeScriptImportResolver.Render(explicitAlias).Contains("Model as ExternalModel"), "Explicit type alias");
        var auto = TypeScriptImportResolver.Resolve(from, [new("ext.Model", true), new("b.Model", true)], registry, symbols, allocateAliases: true);
        Require(auto.Single(x => x.SymbolId == "ext.Model").BindingName == "Model_2", "Stable automatic alias allocation");
        Require(TypeScriptImportResolver.Render(auto) == TypeScriptImportResolver.Render(TypeScriptImportResolver.Resolve(from,
            [new("b.Model", true), new("ext.Model", true)], registry, symbols, allocateAliases: true)), "Alias allocation independent of request order");
        PlannedArtifact Edge(ArtifactDescriptor a, SymbolReference r) => new(a, "Generate", [r], []);
        DependencyGraph.ValidateRuntimeCycles([Edge(from, new("b.Model", true)), Edge(to, new("a.Model", true))], symbols);
        Reject(() => DependencyGraph.ValidateRuntimeCycles([Edge(from, new("b.load")), Edge(to, new("a.load"))], symbols), "RUNTIME_CYCLE");
        var inventory = planner.Build([], "fixture", Overrides(new() { ["departments.TypeScriptModel"] = "client/src/modules/departments/types/DepartmentTypes.ts" }));
        var closure = DependencyGraph.CloseRelocations(inventory, ["departments.FormSchema"], ["departments"]);
        Require(closure.SetEquals(["departments.FormSchema", "departments.TypeScriptModel", "departments.ReactDetail"]), "Relocated dependency and all generated consumers included");
        Require(!closure.Contains("departments.DetailHook"), "Authored hooks never auto-selected");
        var tampered = generated with { Artifacts = generated.Artifacts.Select((item, index) => index == 0 ? item with { Content = item.Content + "// modified" } : item).ToArray() };
        Reject(() => writer.Create(tampered, "GeneratedFilesOnly"), "OUTPUT_INTEGRITY");
        var controllerPath = "server/ptsOffice.Api/Modules/Departments/Controllers/DepartmentsController.cs";
        var csharpInventory = CSharpSourceDiscovery.Inspect(controllerPath, original.Read(controllerPath).Content);
        Require(csharpInventory.ParseErrors == 0 && csharpInventory.Types.Any(t => t.Name == "DepartmentsController" && t.Namespace == "ptsOffice.Api.Modules.Departments"), "Actual C# controller namespace discovery");
        var countryContract = planner.Contracts().Single(c => c.ModuleId == "countries");
        var operations = countryContract.Operations.ToDictionary(x => x.Key, x => x.Value);
        operations["create"] = operations["create"] with { RequestModel = "unknown.Model" };
        Reject(() => CodeGenerator.Api.Generation.Contracts.ModuleContractValidator.Validate(countryContract with { Operations = operations }), "MODULE_CONTRACT");
        Require(!FilePlanningRules.Enabled(countryContract with { FormEnabled = false }, "FormSchema"), "Disabled form not planned");
        // Isolated scanner and registry-sync fixture. Copy only pinned reference files, never edit the actual baseline.
        var temp = Path.Combine(Path.GetTempPath(), "smartoffice-scan-" + Guid.NewGuid().ToString("N"));
        try
        {
            var workspace = Path.Combine(temp, "target");
            var serverCopy = Path.Combine(temp, "server");
            foreach (var file in Directory.GetFiles(Path.Combine(server, "Templates"), "*", SearchOption.AllDirectories))
            {
                var dest = Path.Combine(serverCopy, Path.GetRelativePath(server, file));
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!); File.Copy(file, dest);
            }
            foreach (var item in defaultPlan.Artifacts)
            {
                var dest = Path.Combine(workspace, item.Artifact.OriginalRelativePath.Replace('/', Path.DirectorySeparatorChar));
                Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
                File.WriteAllText(dest, original.Read(item.Artifact.OriginalRelativePath).Content);
            }
            var copiedTemplates = new TemplateRepository(serverCopy);
            var templateFile = Path.Combine(serverCopy, "Templates", "SmartOffice", "React", "Models", "model.ts.sbn");
            var originalTemplate = File.ReadAllText(templateFile);
            using (copiedTemplates.Capture())
            {
                File.WriteAllText(templateFile, originalTemplate + "\n// changed");
                Require(copiedTemplates.Read("react.typescript-model") == originalTemplate, "Template source pinned for current request");
            }
            Require(copiedTemplates.Read("react.typescript-model") != originalTemplate, "Next request sees template edit");
            File.WriteAllText(templateFile, originalTemplate);
            var scannerPlanner = new GenerationPlanner(serverCopy, new ReactListTargetProvider(serverCopy), new TargetContractProvider(serverCopy), copiedTemplates);
            var config = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Generation:TargetWorkspace"] = workspace,
                ["Generation:EnableRegistryWrites"] = "true"
            }).Build();
            var scanner = new TargetProjectScanner(scannerPlanner, original, config);
            var fromPath = Path.Combine(workspace, "client/src/modules/departments/model/DepartmentModel.ts");
            var toPath = Path.Combine(workspace, "client/src/modules/departments/types/DepartmentTypes.ts");
            Directory.CreateDirectory(Path.GetDirectoryName(toPath)!); File.Move(fromPath, toPath);
            var scan = scanner.Scan(default);
            Require(scan.Findings.Single(f => f.ArtifactId == "departments.TypeScriptModel").CanApply, "Exact-content relocation detected");
            Reject(() => scanner.Apply(new("stale", ["departments.TypeScriptModel"]), default), "STALE_PLAN");
            scanner.Apply(new(scan.Fingerprint, ["departments.TypeScriptModel"]), default);
            Require(scannerPlanner.ReadOverrides().Artifacts["departments.TypeScriptModel"] == "client/src/modules/departments/types/DepartmentTypes.ts", "Registry override applied");
            Require(File.Exists(toPath) && !File.Exists(fromPath), "Scanner never modifies target source");
            var generatedPath = Path.Combine(workspace, "client/src/modules/countries/model/CountryModel.ts");
            File.AppendAllText(generatedPath, "\n// previously generated content");
            var generatedHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(File.ReadAllText(generatedPath)))).ToLowerInvariant();
            File.WriteAllText(Path.Combine(workspace, "generation-manifest.json"), JsonSerializer.Serialize(new
            {
                baselineHash = BaselineSourceReader.ExpectedHash,
                artifacts = new[] { new { artifactId = "countries.TypeScriptModel",
                relativePath = "client/src/modules/countries/model/CountryModel.ts", originalRelativePath = "client/src/modules/countries/model/CountryModel.ts",
                ownership = "Generated", contentHash = generatedHash } }
            }));
            var generatedMove = Path.Combine(workspace, "client/src/modules/countries/model/CountryTypes.ts");
            File.Move(generatedPath, generatedMove);
            Require(scanner.Scan(default).Findings.Single(f => f.ArtifactId == "countries.TypeScriptModel").CanApply, "Prior manifest enables exact generated-content relocation discovery");
            File.AppendAllText(generatedMove, "\n// developer change");
            Require(!scanner.Scan(default).Findings.Single(f => f.ArtifactId == "countries.TypeScriptModel").CanApply, "Modified previous generated content not eligible for automatic apply");
            // Exercise the actual Node/TypeScript AST helper when Node and TypeScript are installed.
            Directory.CreateDirectory(Path.Combine(temp, "scripts"));
            File.Copy(Path.Combine(root, "scripts", "inspect-target-symbols.cjs"), Path.Combine(temp, "scripts", "inspect-target-symbols.cjs"));
            var compilerPath = Path.Combine(root, "node_modules", "typescript", "bin", "tsc");
            var previousCompiler = Environment.GetEnvironmentVariable("TSC_PATH");
            try
            {
                if (File.Exists(compilerPath)) Environment.SetEnvironmentVariable("TSC_PATH", compilerPath);
                var previous = Path.Combine(workspace, "client/src/modules/countries/pages/CountryDetail.tsx");
                var modified = Path.Combine(workspace, "client/src/modules/countries/pages/CountryDetailRenamed.tsx");
                File.Move(previous, modified); File.AppendAllText(modified, "\n// developer edit");
                var discovered = scanner.Scan(default);
                if (discovered.DiscoveryNotice is not null) throw new Exception(discovered.DiscoveryNotice);
                var finding = discovered.Findings.Single(f => f.ArtifactId == "countries.ReactDetail");
                Require(finding.Status == "ModifiedMoveReview" && !finding.CanApply && finding.Candidates.Single().EndsWith("CountryDetailRenamed.tsx"), "Modified default-export move identified, review only");
                File.Copy(modified, Path.Combine(workspace, "client/src/modules/countries/pages/AnotherDetail.tsx"));
                Require(scanner.Scan(default).Findings.Single(f => f.ArtifactId == "countries.ReactDetail").Status == "Ambiguous", "Duplicate modified exports conflict");
            }
            finally { Environment.SetEnvironmentVariable("TSC_PATH", previousCompiler); }

        }
        finally { if (Directory.Exists(temp)) Directory.Delete(temp, true); }
        Console.WriteLine("PASS native project plan, ten Scriban artifacts, relative paths, namespace, conflict guards, ZIP and deterministic output.");
    }
    private static void Require(bool condition, string message) { if (!condition) throw new Exception(message); }
    private static void Reject(Action action, string code)
    {
        try { action(); } catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new Exception("Expected diagnostic " + code);
    }
}
