using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Data;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Repositories;
using Microsoft.CodeAnalysis;
using Microsoft.CodeAnalysis.CSharp;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.DependencyInjection;
using CodeGenerator.Api.CodeGeneration.Output;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Projects;

// Test-only native reverse-engineering comparison, separate from live DB and Apply.
if (args.Length == 4 && args[0] == "--reverse-fixture")
{
    await ReverseFixtureComparison.RunAsync(args[1], args[2], args[3]);
    return;
}

// Standard CRUD pair: generated-code consistency, not handwritten source parity.
if (args.Length == 4 && args[0] is ("--standard-crud-pair" or "--standard-crud-trio" or "--contact-v1" or "--department-pilot"))
{
    await StandardCrudPairChecks.RunAsync(args[1], args[2], args[3], includeState: args[0] == "--standard-crud-trio", contact: args[0] == "--contact-v1", departmentOnly: args[0] == "--department-pilot");
    return;
}

// Basic scaffold acceptance: form metadata is the target, not full authored reference parity.
if (args.Length == 4 && args[0] == "--scaffold-fixture")
{
    await BasicScaffoldFixtureChecks.RunAsync(args[1], args[2], args[3]);
    return;
}

// Focused D10 metadata-to-Scriban fixture; no target writes.
if (args.Length == 2 && args[0] == "--declared-section-fixture")
{
    await DeclaredSectionFixtureChecks.RunAsync(Path.GetFullPath(args[1]));
    return;
}

// Developer fixture/DB command; uses the same staging engine as Phase 01B preview.
if (args.Length is not (2 or 3) || args[0] is not ("--fixture" or "--fixture-independent" or "--db") || (args[0] == "--db") != (args.Length == 3))
    throw new ArgumentException("Usage: --fixture or --fixture-independent <Server directory> OR --db <Server directory> <committed PageId>");
var server = Path.GetFullPath(args[1]);
var independent = args[0] == "--fixture-independent";
if (!File.Exists(Path.Combine(server, "CodeGenerator.Api.csproj"))) throw new ArgumentException("Expected the Code Generator Server source directory.");
if (args[0] == "--db")
{
    // Explicit environment-only connection; no configuration or database writes.
    var config = new ConfigurationBuilder().AddEnvironmentVariables().Build();
    var repository = new GenerationMetadataReader(new DbConnectionFactory(config));
    var result = await new ModuleCodeGenerator(server).GenerateAsync(repository, int.Parse(args[2], System.Globalization.CultureInfo.InvariantCulture));
    Console.WriteLine("STAGING ONLY: " + result.OutputDirectory);
    foreach (var file in result.RelativePaths) Console.WriteLine(file);
    foreach (var note in result.ReviewNotes) Console.WriteLine(note);
    return;
}

// Fresh committed-shaped synthetic data, never written to SQL or restored from old tests.
var scratch = Path.Combine(Path.GetTempPath(), "cg-rebuild-phase01-" + Guid.NewGuid().ToString("N"));
try
{
    foreach (var template in TemplateCatalog.StandardCrud)
    {
        var dest = Path.Combine(scratch, "Templates", "StandardCrud", template.TemplatePath);
        Directory.CreateDirectory(Path.GetDirectoryName(dest)!);
        File.Copy(Path.Combine(server, "Templates", "StandardCrud", template.TemplatePath), dest);
    }
    var engine = new ModuleCodeGenerator(scratch);
    // Verify exact AR02 baseline copy planning through the real skeleton provider.
    if (!independent)
    using (var baseHost = new HostBuilder().UseContentRoot(server).Build())
    {
        var environment = baseHost.Services.GetRequiredService<IHostEnvironment>();
        var plan = new ProjectSkeletonProvider(environment, paths: TestReferenceRoots.BootstrapPaths(environment, TestReferenceRoots.Bootstrap())).PlanBaseProject("AR02Fixture", default);
        Require(plan.Artifacts.Count == 1870 && plan.Artifacts.All(a => a.ExactCopyBytes is not null), "AR03 B01 exact copy inventory under AR02 compatibility contract");
    }
    foreach (var fixture in new[] { Fixture("RebuildAlpha", "rebuildalpha", 9510, 3100, 1501), Fixture("RebuildBeta", "rebuildbeta", 9520, 3200, 1502) })
    {
        var page = fixture.Layout.Document.AppPages.Single();
        var model = GenerationMetadataBuilder.Build(fixture, page.PageID);
        Require(model.PrimaryKeyColumnId == fixture.Table.PrimaryKeyColumnId && model.Fields.Length == fixture.Layout.Columns.Length, "AppTables key and AppColumns coverage");
        var first = await engine.RenderAsync(model);
        var repeat = await engine.RenderAsync(model);
        Require(first.SequenceEqual(repeat), "Deterministic rendering");
        Require(first.Count == 23 && first.All(f => !f.Content.Contains("{{ entity_name }}") && (f.RelativePath.Contains(model.EntityName) || f.RelativePath.Contains(model.ModuleKey) || f.RelativePath.Contains(model.ServerModuleNamespace))) && first.Select(f => f.RelativePath).Distinct(StringComparer.OrdinalIgnoreCase).Count() == 23, "Generic file names and resolved tokens");
        Require(first.Any(f => f.TemplateId == "B05") && first.Any(f => f.TemplateId == "B07"), "AR02 repository/service templates present");
        var repoSource = first.Single(f => f.TemplateId == "B05").Content;
        var serviceSource = first.Single(f => f.TemplateId == "B07").Content;
        Require(repoSource.Contains("DbExecutor db") && repoSource.Contains("[RecordId]=@KeyValue") && repoSource.Contains("WITH (UPDLOCK)") && repoSource.Contains("EnsureTransaction(masterData: true)"), "AR02 parameterized SQL and lock contract");
        Require(repoSource.Contains("Repository write preview blocked") && !repoSource.Contains("IWriteSession"), "Incomplete SQL metadata blocks writes");
        Require(serviceSource.Contains("ExecuteMasterDataAsync") && serviceSource.Contains("repository.GetAsync(id, ct)") && !serviceSource.Contains("ExpectedRowVersion"), "AR02 versionless service and transaction owner");
        Require(first.Single(f => f.TemplateId == "R06").Content.Contains("gridId={ APPLICATION_GRID_IDS." + model.GridKey + " }") && first.Single(f => f.TemplateId == "R07").Content.Contains("detail.data.recordId") && first.Single(f => f.TemplateId == "B01").Content.Contains("saved.RecordId"), "Saved grid and non-Id primary key");
        // B01 syntax is checked below; full semantic target compilation requires AR02 target framework build.
        var backend = first.Single(f => f.TemplateId == "B02").Content;
        var react = first.Single(f => f.TemplateId == "R03").Content;
        var requests = first.Single(f => f.TemplateId == "B03").Content;
        var schema = first.Single(f => f.TemplateId == "R04").Content;
        var ids = first.Single(f => f.TemplateId == "R01").Content;
        Require(backend.Contains("public int RecordId") && backend.Contains("public string? Description") && requests.Contains("FieldChange<string?> Name"), "App-only logical type and preview write candidate");
        Require(!requests.Contains("RecordId") && !requests.Contains("CreatedUtc"), "Protected technical fields");
        Require(requests.Contains("[Required]") && requests.Contains("[StringLength(150)]") && !requests.Contains("ExpectedRowVersion"), "Request validation and no invented concurrency");
        Require(schema.Contains("\"ColumnId\":" + (model.PrimaryKeyColumnId + 1)) && schema.Contains("\"ControlType\":\"TXT\"") && !schema.Contains("CreatedUtc"), "Schema from committed controls and AppColumn identity");
        Require(schema.IndexOf("\"ColumnName\":\"name\"", StringComparison.Ordinal) < schema.IndexOf("\"ColumnName\":\"description\"", StringComparison.Ordinal), "Schema follows saved layout order");
        Require(ids.Contains(": " + model.ParentTabId) && ids.Contains(": " + model.ListTabId) && ids.Contains(": " + model.DetailTabId), "Explicit tab IDs");
        Require(first.Single(f => f.TemplateId == "R10").Content.Contains("('/" + model.ModuleKey + "')"), "Metadata-derived route");
        Require(first.Single(f => f.TemplateId == "B04").Content.Contains("GetForUpdateAsync(int id, CancellationToken ct)") && !first.Single(f => f.TemplateId == "B04").Content.Contains("IWriteSession") && first.Single(f => f.TemplateId == "B06").Content.Contains("Patch" + model.EntityName + "Command"), "Existing target interface contracts");
        Require(react.Contains("description: string | null;") && react.Contains("isActive: boolean | null;") && react.Contains("recordId: number;"), "React wire fields without inferred defaults");
        Require(react.Contains("hiddenValue: string | null;") && backend.Contains("public string? HiddenValue"), "Hidden fields still in backend/entity model");
        Require(!react.Contains("rowVersion") && !backend.Contains("RowVersion"), "No invented technical field");
        Require(backend.Contains("public string? Name") && model.ReviewNotes.Any(n => n.StartsWith("D016")), "UI requiredness does not infer SQL nullability");
        Require(react.Contains("return {  };"), "No invented defaults");
        var detailForm = first.Single(f => f.TemplateId == "R05").Content;
        Require(detailForm.Contains("<BsFieldScope") && detailForm.Contains("<BsPageColumns layout=\"grid\">") && detailForm.Contains("appSectionId={501}") && !detailForm.Contains("layoutId="), "Existing BS wrappers and saved section IDs");
        Require(!detailForm.Contains("<style>") && first.All(f=>f.TemplateId != "R05CSS") && detailForm.Contains("<BsPageColumn span={6}>") && detailForm.Contains("responsive=\"container\""), "Content-height outer section and AR03 inner row-major spans");
        // Test the actual normalized-layout-to-Scriban path without inventing SQL metadata.
        var ordinarySection = model.FormLayout.Sections.Single();
        var fullWidth = ordinarySection with { Geometry = new FormGeometry(1, 1, 1, 12),
            Controls = ordinarySection.Controls.Select((c,i) => c with { Geometry = new FormGeometry(i+1,1,1,12) }).ToArray() };
        async Task<IReadOnlyList<GeneratedFile>> LayoutFiles(FormSectionPlacement section) => await engine.RenderAsync(model with { FormLayout = new FormLayoutMetadata(12, [section]) });
        async Task<string> LayoutOutput(FormSectionPlacement section) => (await LayoutFiles(section)).Single(f => f.TemplateId == "R05").Content;
        var fullWidthForm = await LayoutOutput(fullWidth);
        Require(!fullWidthForm.Contains("<style>") && !fullWidthForm.Contains("layoutId=") &&
            System.Text.RegularExpressions.Regex.Matches(fullWidthForm, "<BsPageColumn span=\\{12\\}>").Count == 2,
            "AR03 simple full-width outer and one grouped inner column; no placement CSS");
        var twoBands = new[]{fullWidth with {Geometry=new FormGeometry(1,1,8,4),AutoHeight=true},fullWidth with {LayoutId=9999,SectionId=9999,Geometry=new FormGeometry(1,5,2,8),AutoHeight=true}};
        var bandFiles = await engine.RenderAsync(model with {FormLayout=new FormLayoutMetadata(12,twoBands)});
        var bandForm = bandFiles.Single(f=>f.TemplateId=="R05").Content;
        Require(bandFiles.All(f=>f.TemplateId!="R05CSS") && bandForm.Contains("xl={4}") && bandForm.Contains("xl={8}") && !bandForm.Contains("<style>"),"side-by-side natural-height sections use framework widths");
        var partialRows = fullWidth with {Controls=fullWidth.Controls.Select((c,i)=>c with {Geometry=new FormGeometry(i+1,1,1,4)}).ToArray()};
        var partialFiles = await LayoutFiles(partialRows);
        Require(partialFiles.All(f=>f.TemplateId!="R05CSS") && partialFiles.Single(f=>f.TemplateId=="R05").Content.Contains("span={4}"),"left-aligned partial rows preserve width without placement CSS");
        var gappedSection = fullWidth with { Controls = fullWidth.Controls.Select((c,i) => i == 0 ? c with { Geometry = new FormGeometry(1,2,1,11) } : c).ToArray() };
        var gappedFiles = await LayoutFiles(gappedSection);
        Require(gappedFiles.Single(f=>f.TemplateId=="R05CSS").Content.Contains("grid-column: 2 / span 11;") && gappedFiles.Single(f=>f.TemplateId=="R05").Content.Contains(".generated.css") && !gappedFiles.Single(f=>f.TemplateId=="R05").Content.Contains("<style>"), "AR03 interior gap preserves geometry in owned companion stylesheet");
        var outOfOrder = fullWidth with { Controls = fullWidth.Controls.Reverse().ToArray() };
        var outOfOrderForm = await LayoutOutput(outOfOrder);
        Require((await LayoutFiles(outOfOrder)).Single(f=>f.TemplateId=="R05CSS").Content.Contains("AR03 exact geometry fallback") &&
            outOfOrderForm.IndexOf("fieldName={\"" + model.Fields.Single(f=>f.ColumnId==outOfOrder.Controls[0].ColumnId).WireName + "\"}", StringComparison.Ordinal) <
            outOfOrderForm.IndexOf("fieldName={\"" + model.Fields.Single(f=>f.ColumnId==outOfOrder.Controls[^1].ColumnId).WireName + "\"}", StringComparison.Ordinal),
            "AR03 fallback retains committed focus order");
        var originalDoc = fixture.Layout.Document;
        var movedDoc = originalDoc with {
            AppLayoutMappings = originalDoc.AppLayoutMappings.Select(p => p.LayoutID switch {
                5 => p with { ColSpan = 3, RowSpan = 2 }, 6 => p with { ColSpan = 2, RowSpan = 2 },
                7 => p with { ColumnNo = 3, ColSpan = 2 }, 8 => p with { ParentLayoutID = 9, RowNo = 1, ColSpan = 3 }, _ => p
            }).Append(new DesignerLayout(9, "Section", 4, null, null, 502, null, 1, 1, 4, 1, 5)).ToArray(),
            AppSections = originalDoc.AppSections.Append(new DesignerSection(502,"extra","Extra","Form",1,null,2,true,false,true)).ToArray(),
            AppLayoutProperties = [new(1, JsonSerializer.SerializeToElement(new { LayoutUnits = 8 })), new(5, JsonSerializer.SerializeToElement(new { SectionColumns = 4, AutoHeight = true })), new(9, JsonSerializer.SerializeToElement(new { SectionColumns = 3, AutoHeight = false }))]
        };
        var moved = new AppGenerationSnapshot(new(movedDoc, fixture.Layout.Columns), fixture.Table);
        var movedModel = GenerationMetadataBuilder.Build(moved, page.PageID);
        var movedOutput = await engine.RenderAsync(movedModel);
        var movedForm = movedOutput.Single(f => f.TemplateId == "R05").Content;
        var movedCss = movedOutput.Single(f=>f.TemplateId=="R05CSS").Content;
        Require(movedCss.Contains("repeat(8, minmax(0, 1fr))") && movedCss.Contains("repeat(4, minmax(0, 1fr))") && movedForm.Contains("<BsPageColumn span={12}>"), "8-track page, complex 4-track section and equivalent full-width 3-track section");
        Require(movedCss.Contains("grid-column: 1 / span 3;") && movedCss.Contains("grid-row: 1 / span 2;") && movedForm.Contains("appSectionId={502}") && !movedForm.Contains("layoutId="), "Fractional twelfth avoided; row span and moved section identity");
        Require(movedModel.FormLayout.Sections.Single(s => s.SectionId == 502).Controls.Single().ColumnId == model.PrimaryKeyColumnId + 3, "Moved control follows parent layout ID");
        Require(backend == movedOutput.Single(f => f.TemplateId == "B02").Content, "Layout-only change leaves backend model unchanged");
        string Code(IReadOnlyList<GeneratedFile> files, string id) => files.Single(f => f.TemplateId == id).Content;
        Require(Code(first,"R09") != Code(movedOutput,"R09") && Code(movedOutput,"R09").Contains("id: \"extra\"") && Code(first,"R03") == Code(movedOutput,"R03") && Code(first,"R07") == Code(movedOutput,"R07"), "Moved control changes hook membership but not model/page");
        var spanOnly = movedDoc with { AppLayoutMappings = movedDoc.AppLayoutMappings.Select(p => p.LayoutID == 6 ? p with { RowSpan = 1 } : p).ToArray() };
        var spanOutput = await engine.RenderAsync(GenerationMetadataBuilder.Build(new(new(spanOnly, fixture.Layout.Columns), fixture.Table), page.PageID));
        Require(Code(spanOutput,"R09") == Code(movedOutput,"R09") && Code(spanOutput,"R05") != Code(movedOutput,"R05"), "Geometry-only change must not churn hook");
        Require(Code(first,"R09").Contains("record.recordId") && !Code(first,"R09").Contains("expectedVersion"), "Registered nonstandard key, no fabricated concurrency");
        Require(movedOutput.SequenceEqual(await engine.RenderAsync(movedModel)), "Deterministic geometry output");
        foreach (var invalidLayout in new[] { movedDoc with { AppLayoutMappings = movedDoc.AppLayoutMappings.Select(p => p.LayoutID == 7 ? p with { ColumnNo = 1 } : p).ToArray() }, movedDoc with { AppLayoutMappings = movedDoc.AppLayoutMappings.Select(p => p.LayoutID == 7 ? p with { RowNo = null } : p).ToArray() } })
        {
            try { GenerationMetadataBuilder.Build(new(new(invalidLayout, fixture.Layout.Columns), fixture.Table), page.PageID); throw new Exception("Expected invalid geometry rejection"); }
            catch (InvalidOperationException ex) when (ex.Message.StartsWith("CG_REBUILD_FORM_LAYOUT:")) { }
        }
        var nameColumn = fixture.Layout.Columns.Single(c => c.ColumnName == "Name");
        nameColumn.IsReadOnly = true;
        var readonlyModel = GenerationMetadataBuilder.Build(fixture, page.PageID);
        var readonlyOutput = await engine.RenderAsync(readonlyModel);
        Require(readonlyModel.Fields.Single(f => f.PropertyName == "Name") is { VisibleFormControl: true, FormCandidate: false }, "Read-only visible but excluded from write");
        Require(readonlyOutput.Single(f => f.TemplateId == "R05").Content.Contains("fieldName={\"name\"} disabled") && readonlyOutput.Single(f => f.TemplateId == "R04").Content.Contains("\"IsReadOnly\":true") && !readonlyOutput.Single(f => f.TemplateId == "B03").Content.Contains("FieldChange<string?> Name"), "Read-only rendering, schema and write separation");
        Require(readonlyOutput.Single(f => f.TemplateId == "R03").Content.Contains("Pick<"), "React request excludes readonly fields");
        nameColumn.IsReadOnly = null;
        nameColumn.IsDisabled = true;
        var disabledModel = GenerationMetadataBuilder.Build(fixture, page.PageID);
        var disabledOutput = await engine.RenderAsync(disabledModel);
        Require(disabledModel.Fields.Single(f => f.PropertyName == "Name") is { VisibleFormControl: true, FormCandidate: false, FormDisabled: true } && disabledOutput.Single(f => f.TemplateId == "R04").Content.Contains("\"IsDisabled\":true"), "Disabled control remains visible, not writable");
        nameColumn.IsDisabled = null;
        nameColumn.IsHidden = true;
        var hiddenOutput = await engine.RenderAsync(GenerationMetadataBuilder.Build(fixture, page.PageID));
        Require(!hiddenOutput.Single(f => f.TemplateId == "R05").Content.Contains("fieldName={\"name\"}") && !hiddenOutput.Single(f => f.TemplateId == "R04").Content.Contains("\"ColumnName\":\"name\""), "Hidden control is excluded from R04/R05");
        nameColumn.IsHidden = null;
        nameColumn.SqlDataType = "nvarchar";
        nameColumn.SqlIsNullable = false;
        nameColumn.SqlIsIdentity = false;
        nameColumn.SqlIsComputed = false;
        nameColumn.SqlIsRowVersion = false;
        nameColumn.SqlDefaultExpression = "(N'')";
        var activeColumn = fixture.Layout.Columns.Single(c => c.ColumnName == "IsActive");
        activeColumn.SqlIsComputed = true;
        activeColumn.SqlComputedExpression = "CONVERT(bit, 1)";
        var hiddenColumn = fixture.Layout.Columns.Single(c => c.ColumnName == "HiddenValue");
        hiddenColumn.SqlDataType = "rowversion";
        hiddenColumn.SqlIsNullable = false;
        hiddenColumn.SqlIsRowVersion = true;
        var explicitModel = GenerationMetadataBuilder.Build(fixture, page.PageID);
        var explicitOutput = await engine.RenderAsync(explicitModel);
        Require(Code(explicitOutput, "B07").Contains("command.ExpectedRowVersion != Convert.ToBase64String(current.HiddenValue)") && Code(explicitOutput, "B07").IndexOf("GetForUpdateAsync", StringComparison.Ordinal) < Code(explicitOutput, "B07").IndexOf("ROW_VERSION_CONFLICT", StringComparison.Ordinal), "AR02 captured RowVersion after locked read");
        Require(explicitModel.Fields.Single(f => f.PropertyName == "Name").SqlDefaultExpression == "(N'')", "Default retained as metadata only");
        Require(explicitOutput[0].Content.Contains("public string Name") && !explicitOutput[0].Content.Contains("public string? Name"), "Explicit SQL NOT NULL drives C# model");
        Require(explicitOutput[1].Content.Contains("name: string;") && explicitOutput[1].Content.Contains("hiddenValue: string;"), "Explicit SQL nullability and rowversion wire type");
        Require(explicitOutput[0].Content.Contains("public byte[] HiddenValue") && !explicitOutput.Single(f => f.TemplateId == "B03").Content.Contains("IsActive") && explicitOutput.Single(f => f.TemplateId == "B03").Content.Contains("ExpectedRowVersion") && explicitOutput[1].Content.Contains("& { hiddenValue: string }"), "RowVersion and computed protection");
        Require(Code(explicitOutput,"R07").Contains("recordVersion: record.hiddenValue") && Code(explicitOutput,"R09").Contains("context.expectedVersion") && Code(explicitOutput,"R09").Contains("hiddenValue: revision") && Code(explicitOutput,"R09").Contains("revision: saved.hiddenValue"), "Registered revision adapter and accepted revision");
        Require(Code(explicitOutput,"R03").Contains("name: \"\""), "Safe registered text literal initial value");
        Require(!explicitOutput[0].Content.Contains("CONVERT(bit, 1)"), "Expressions are not emitted into model");
        nameColumn.SqlDataType = null; nameColumn.SqlIsNullable = null; nameColumn.SqlIsIdentity = null;
        nameColumn.SqlIsComputed = null; nameColumn.SqlIsRowVersion = null; nameColumn.SqlDefaultExpression = null;
        activeColumn.SqlIsComputed = null; activeColumn.SqlComputedExpression = null;
        hiddenColumn.SqlDataType = null; hiddenColumn.SqlIsNullable = null; hiddenColumn.SqlIsRowVersion = null;
        var keyColumn = fixture.Layout.Columns.Single(c => c.ColumnId == fixture.Table.PrimaryKeyColumnId);
        keyColumn.SqlIsNullable = true;
        try { GenerationMetadataBuilder.Build(fixture, page.PageID); throw new InvalidOperationException("Expected invalid key nullability."); }
        catch (MetadataValidationException) { }
        keyColumn.SqlIsNullable = null;
        foreach (var file in first.Concat(explicitOutput).Where(f => f.RelativePath.EndsWith(".cs")))
        {
            var syntax = CSharpSyntaxTree.ParseText(file.Content, new CSharpParseOptions(LanguageVersion.CSharp12));
            Require(!syntax.GetDiagnostics().Any(d => d.Severity == DiagnosticSeverity.Error), "Generated C# syntax: " + file.TemplateId);
        }
        if (!independent)
        {
            var shared = Path.Combine(TestReferenceRoots.Reference(), "server", "ptsOffice.Api", "Shared", "Application");
            var parseOptions = new CSharpParseOptions(LanguageVersion.CSharp12);
            var sharedTrees = new[] { "FieldChange.cs", "WriteExecution.cs", "ApplicationFailure.cs", "MasterDataInputs.cs",
                "../../Infrastructure/Http/Validation/MasterDataJsonReader.cs", "../../Infrastructure/Text/RichTextSanitizer.cs" }
                .Select(name => CSharpSyntaxTree.ParseText(File.ReadAllText(Path.Combine(shared, name)), parseOptions));
            var implicitUsings = CSharpSyntaxTree.ParseText("global using System; global using System.Collections.Generic; global using System.Linq; global using System.Threading; global using System.Threading.Tasks;", parseOptions);
            var references = ((string)AppContext.GetData("TRUSTED_PLATFORM_ASSEMBLIES")!).Split(Path.PathSeparator).Select(path => MetadataReference.CreateFromFile(path));
            foreach (var output in new[] { first, explicitOutput })
            {
                var compilation = CSharpCompilation.Create("GeneratedContractProbe", output.Where(f => f.RelativePath.EndsWith(".cs") && f.TemplateId is not ("B01" or "B05" or "B07"))
                    .Select(f => CSharpSyntaxTree.ParseText(f.Content, parseOptions)).Concat(sharedTrees).Append(implicitUsings), references,
                    new CSharpCompilationOptions(OutputKind.DynamicallyLinkedLibrary, nullableContextOptions: NullableContextOptions.Enable));
                var errors = compilation.GetDiagnostics().Where(x => x.Severity == DiagnosticSeverity.Error).ToArray();
                Require(errors.Length == 0, "Generated contract compilation: " + string.Join("; ", errors.Select(e => e.ToString())));
            }
        }
        var description = fixture.Layout.Columns.Single(c => c.ColumnName == "Description");
        description.ControlType = "DRP"; description.OptionsJson = "[\"one\",{\"Value\":\"two\",\"Label\":\"Two\"}]";
        var optionOutput = await engine.RenderAsync(GenerationMetadataBuilder.Build(fixture, page.PageID));
        Require(optionOutput.Single(f => f.TemplateId == "R04").Content.Contains("\"Options\":[\"one\""), "Static options from AppColumnProperties");
        description.OptionsJson = "[\"same\",\"same\"]";
        var deferred = GenerationMetadataBuilder.Build(fixture, page.PageID);
        Require(deferred.ReviewNotes.Any(n => n.Contains("D023 R04 Description")) && deferred.Fields.Single(f => f.PropertyName == "Description").FormSchema is null, "Invalid schema field deferred without blocking model generation");
        var deferredOutput = await engine.RenderAsync(deferred);
        Require(deferredOutput.Count == 23 && deferredOutput.Single(f => f.TemplateId == "R05").Content.Contains("Review required: Description"), "Other templates continue; unsupported control receives explicit review placeholder");
        Require(!deferred.Fields.Single(f => f.PropertyName == "Description").FormCandidate && !Code(deferredOutput,"R09").Contains("values.description") && !Code(deferredOutput,"B03").Contains("FieldChange<string?> Description"), "Unsupported placeholder excluded from payload and backend write contract");
        description.ControlType = "TXT"; description.OptionsJson = null;
        var staged = await engine.GeneratePreviewAsync(fixture, page.PageID);
        Require(staged.RelativePaths.Length == 24 && File.Exists(Path.Combine(staged.OutputDirectory, "preview-manifest.json")), "Staging output");
        var metadataSql = CommittedMetadataSql.Build(fixture, model);
        Require(metadataSql == CommittedMetadataSql.Build(fixture, model), "Deterministic SQL snapshot");
        var gridChanged = originalDoc with { AppGridColumns = originalDoc.AppGridColumns.Select(c => c with { ColumnHeader = "O'Reilly $(TOKEN)\nGO", ColumnWidth = 189 }).ToArray() };
        var gridChangedSnapshot = new AppGenerationSnapshot(new(gridChanged, fixture.Layout.Columns), fixture.Table);
        var gridChangedSql = CommittedMetadataSql.Build(gridChangedSnapshot, GenerationMetadataBuilder.Build(gridChangedSnapshot, page.PageID));
        Require(gridChangedSql.RelativePath == metadataSql.RelativePath && gridChangedSql.Content != metadataSql.Content && gridChangedSql.Content.Contains("CONVERT(nvarchar(max), 0x") && !gridChangedSql.Content.Contains("$(TOKEN)"), "Grid presentation change and SQLCMD-safe serialization");
        Require(CommittedMetadataSql.Build(moved, movedModel).Content != metadataSql.Content, "Layout-only change regenerates SQL snapshot");
        var badGrid = originalDoc with { AppGridSources = originalDoc.AppGridSources.Append(new DesignerGridSource(99999, model.GridId, model.TableId, null, null)).ToArray() };
        Reject(() => CommittedMetadataSql.Build(new(new(badGrid, fixture.Layout.Columns), fixture.Table), model));
        Require(staged.RelativePaths.Contains(metadataSql.RelativePath) && File.ReadAllText(Path.Combine(staged.OutputDirectory, metadataSql.RelativePath)) == metadataSql.Content, "Metadata SQL staging and deterministic artifact");
        Require(metadataSql.Content.Contains("INSERT dbo.[AppGrids]") && metadataSql.Content.Contains("INSERT dbo.[AppGridColumns]") && metadataSql.Content.Contains("INSERT dbo.[AppLayoutMappings]") && !metadataSql.Content.Contains("UPDATE dbo.") && !metadataSql.Content.Contains("DELETE FROM"), "Non-destructive metadata deployment");
        Require(metadataSql.Content.Contains("sys.sp_getapplock") && metadataSql.Content.Contains("ROLLBACK TRANSACTION"), "Metadata deployment transaction guard");
        foreach (var file in first) Require(File.ReadAllText(Path.Combine(staged.OutputDirectory, file.RelativePath)) == file.Content, "File bytes match render");
        // Actual comparator: new, modified and unchanged with CRLF/BOM; unrelated target bytes stay intact.
        var generatorRoot = Path.Combine(scratch, "host");
        Directory.CreateDirectory(generatorRoot);
        var target = Path.Combine(scratch, "target-" + model.ModuleKey);
        Directory.CreateDirectory(target);
        using var host = new HostBuilder().UseContentRoot(generatorRoot).Build();
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(new Dictionary<string, string?>
        { ["Workspaces:ApprovedRoots:0"] = scratch }).Build();
        var paths = new WorkspacePathValidator(configuration, host.Services.GetRequiredService<IHostEnvironment>());
        var sourceReader = new WorkspaceSourceReader(paths);
        var workspace = new WorkspaceContext(Guid.NewGuid().ToString("N"), 1, "Fixture", target, "Existing",
            WorkspaceTargetContract.BaseProject, "DefaultConnection", new(new(), new()));
        var original = Path.Combine(target, first[0].RelativePath);
        Directory.CreateDirectory(Path.GetDirectoryName(original)!);
        File.WriteAllText(original, first[0].Content.Replace("\n", "\r\n"), new System.Text.UTF8Encoding(true));
        var unrelated = Path.Combine(target, "keep.txt");
        File.WriteAllText(unrelated, "unrelated");
        var originalBytes = File.ReadAllBytes(original);
        var compared = WorkspaceModelPreview.Compare(workspace, sourceReader, first);
        Require(compared.Single(x => x.TemplateId == first[0].TemplateId).Status == "Unchanged" && compared.Count(x => x.Status == "New") == first.Count - 1, "New and unchanged statuses with target formatting");
        var changed = first.Select((f, i) => i == 0 ? f with { Content = f.Content + "// preview change\n" } : f).ToArray();
        var modified = WorkspaceModelPreview.Compare(workspace, sourceReader, changed).Single(x => x.TemplateId == first[0].TemplateId);
        Require(modified.Status == "Modified" && modified.OriginalContent is not null && modified.GeneratedContent.EndsWith("// preview change\n"), "Modified diff content");
        Require(File.ReadAllBytes(original).SequenceEqual(originalBytes) && File.ReadAllText(unrelated) == "unrelated" && !File.Exists(Path.Combine(target, first[1].RelativePath)), "No target writes, creation or retirement");
        Console.WriteLine("PASS read-only workspace comparison: " + model.EntityName);
        if (!independent) await SharedRegistrationChecks.Run(server, engine, model, first, workspace, sourceReader);
        FreshLifecycleChecks.Run(paths, workspace, first, original, originalBytes);
        var flat = fixture with { Layout = fixture.Layout with { Document = fixture.Layout.Document with { AppLayoutMappings = fixture.Layout.Document.AppLayoutMappings.Where(p => p.LayoutID != 2).ToArray() } } };
        Reject(() => GenerationMetadataBuilder.Build(flat, page.PageID));
        Reject(() => GenerationMetadataBuilder.Build(fixture with { Table = new AppTable { TableId = fixture.Table.TableId, TableName = fixture.Table.TableName, PrimaryKeyColumnId = fixture.Table.PrimaryKeyColumnId, IsStandardGridSource = false } }, page.PageID));
        Reject(() => GenerationMetadataBuilder.Build(fixture with { Layout = fixture.Layout with { Columns = fixture.Layout.Columns.Where(c => c.ColumnName != "Name").ToArray() } }, page.PageID));
        Console.WriteLine("PASS fixture: " + model.EntityName + " (actual Scriban render, syntax, staging, rejection)");
    }
    // Explicitly placed read-only identity shares the Add/Edit layout without entering validation or writes.
    var presentationFixture = Fixture("PresentationProbe", "presentationprobes", 9580, 3800, 1508);
    var presentationKey = presentationFixture.Layout.Columns.Single(c => c.ColumnId == presentationFixture.Table.PrimaryKeyColumnId);
    presentationKey.FieldName = "recordId"; presentationKey.ColumnHeader = "Record ID";
    presentationKey.ControlType = "ROV"; presentationKey.IsReadOnly = true; presentationKey.IncludedInForm = true;
    var presentationDoc = presentationFixture.Layout.Document with { AppLayoutMappings = presentationFixture.Layout.Document.AppLayoutMappings
        .Append(new DesignerLayout(9, "Control", 5, null, null, null, presentationKey.ColumnId, 3, 2, 7, 1, 6)).ToArray() };
    var presentationModel = GenerationMetadataBuilder.Build(presentationFixture with { Layout = new(presentationDoc, presentationFixture.Layout.Columns) }, 3800);
    var presentationOutput = await engine.RenderAsync(presentationModel);
    Require(presentationModel.Fields.Single(f => f.ColumnId == presentationKey.ColumnId) is { VisibleFormControl: true, FormCandidate: false }, "ROV layout and write exclusion");
    Require(presentationOutput.Single(f => f.TemplateId == "R05").Content.Contains("validationRegistration=\"presentation\"") && presentationOutput.Single(f => f.TemplateId == "R05").Content.Contains("record?.recordId"), "ROV reads persisted record");
    Require(presentationOutput.Single(f => f.TemplateId == "R07").Content.Contains("record={record}") && presentationOutput.Single(f => f.TemplateId == "R04").Content.Contains("field.ControlType !== 'ROV'"), "Presentation record and validation exclusion");
    Require(!presentationOutput.Single(f => f.TemplateId == "B03").Content.Contains("RecordId"), "Presentation identity excluded from backend writes");
    Console.WriteLine("PASS explicit presentation identity fixture");
    var auditColumn = presentationFixture.Layout.Columns.Single(c => c.ColumnName == "CreatedUtc");
    auditColumn.FieldName = "createdUtc"; auditColumn.ColumnHeader = "Created At";
    auditColumn.ControlType = "DTM"; auditColumn.ValueKind = "instant";
    auditColumn.IsReadOnly = true; auditColumn.IncludedInForm = true;
    var auditDoc = presentationDoc with { AppLayoutMappings = presentationDoc.AppLayoutMappings
        .Append(new DesignerLayout(10, "Control", 5, null, null, null, auditColumn.ColumnId, 4, 3, 1, 1, 6)).ToArray() };
    var auditModel = GenerationMetadataBuilder.Build(presentationFixture with { Layout = new(auditDoc, presentationFixture.Layout.Columns) }, 3800);
    var auditOutput = await engine.RenderAsync(auditModel);
    Require(auditModel.Fields.Single(f => f.ColumnId == auditColumn.ColumnId) is { IsPersistedPresentation: true, FormCandidate: false }, "Temporal presentation metadata");
    Require(auditOutput.Single(f => f.TemplateId == "R05").Content.Contains("<BsDateTimeInputControl") && auditOutput.Single(f => f.TemplateId == "R05").Content.Contains("record?.createdUtc"), "Temporal presentation persisted value");
    Require(auditOutput.Single(f => f.TemplateId == "R04").Content.Contains("field.IsReadOnly") && !auditOutput.Single(f => f.TemplateId == "R09").Content.Contains("createdUtc: record.createdUtc"), "Temporal presentation validation/projection exclusion");
    Require(!auditOutput.Single(f => f.TemplateId == "B03").Content.Contains("CreatedUtc"), "Temporal presentation write exclusion");
    Console.WriteLine("PASS temporal presentation fixture");
    // Native reader/rule regression: render the actual fresh templates with committed-shaped app metadata.
    var inputFixture = Fixture("InputProbe", "inputprobes", 9540, 3400, 1504);
    var inputColumns = inputFixture.Layout.Columns;
    var inputName = inputColumns.Single(c => c.ColumnName == "Name");
    inputName.SqlDataType = "nvarchar"; inputName.SqlIsNullable = false; inputName.Length = 5;
    var inputDescription = inputColumns.Single(c => c.ColumnName == "Description");
    inputDescription.SqlDataType = "nvarchar"; inputDescription.SqlIsNullable = true; inputDescription.IsRequired = false;
    inputDescription.ControlType = "DRP"; inputDescription.OptionsJson = "[\"one\",\"two\"]";
    var inputActive = inputColumns.Single(c => c.ColumnName == "IsActive");
    inputActive.SqlDataType = "bit"; inputActive.SqlIsNullable = false; inputActive.SqlDefaultExpression = "(1)";
    var quantity = inputColumns.Single(c => c.ColumnName == "CreatedUtc");
    quantity.ColumnName = "Quantity"; quantity.FieldName = "quantity"; quantity.ColumnHeader = "Quantity";
    quantity.DataType = "integer"; quantity.ControlType = "NUM"; quantity.SqlDataType = "smallint";
    quantity.SqlIsNullable = true; quantity.Min = "0"; quantity.Max = "10";
    var inputDoc = inputFixture.Layout.Document;
    inputFixture = inputFixture with { Layout = inputFixture.Layout with { Document = inputDoc with {
        AppLayoutMappings = inputDoc.AppLayoutMappings.Append(new DesignerLayout(9, "Control", 5, null, null, null, quantity.ColumnId, 3, 2, 7, 1, 6)).ToArray()
    } } };
    var inputVersion = inputColumns.Single(c => c.ColumnName == "HiddenValue");
    foreach (var versioned in new[] { false, true })
    {
        inputVersion.SqlDataType = versioned ? "rowversion" : null;
        inputVersion.SqlIsRowVersion = versioned ? true : null;
        inputVersion.SqlIsNullable = versioned ? false : null;
        inputVersion.FieldName = versioned ? "revisionToken" : null;
        var inputModel = GenerationMetadataBuilder.Build(inputFixture, 3400);
        var inputOutput = await engine.RenderAsync(inputModel);
        if (!independent) BackendInputChecks.Run(server, inputOutput, versioned);
        inputActive.SqlDefaultExpression = "CONVERT(bit, 1)";
        var nonliteralOutput = await engine.RenderAsync(GenerationMetadataBuilder.Build(inputFixture, 3400));
        if (!independent) BackendInputChecks.Run(server, nonliteralOutput, versioned, nonliteral: true);
        inputActive.SqlDefaultExpression = "(1)";
    }
    await GenericOptionTemporalChecks.RunAsync(engine, Fixture("ControlProbe", "controlprobes", 9560, 3600, 1506));
    // Unknown placeholders must fail before creating a completed staging run.
    var before = Directory.GetDirectories(Path.Combine(scratch, "GeneratedOutput")).Length;
    File.AppendAllText(Path.Combine(scratch, "Templates", "StandardCrud", "React", "Model.sbn"), "\n{{ missing_token }}\n");
    var bad = Fixture("RebuildGamma", "rebuildgamma", 9530, 3300, 1503);
    var failed = false;
    try { await engine.GeneratePreviewAsync(bad, 3300); } catch (Exception) { failed = true; }
    Require(failed && Directory.GetDirectories(Path.Combine(scratch, "GeneratedOutput")).Length == before, "No partial completed output on template failure");
    Console.WriteLine(independent ? "PASS independent Phase 01 fixture subset. External bootstrap, shared-target semantic compilation, registration composition and native backend input probes were not run."
        : "PASS Phase 01 fixture suite. No SQL, production apply, or full CRUD test performed.");
}
finally { if (Directory.Exists(scratch)) Directory.Delete(scratch, true); }

static void Require(bool condition, string message) { if (!condition) throw new InvalidOperationException("Assertion failed: " + message); }
static void Reject(Action action) { try { action(); } catch (InvalidOperationException) { return; } throw new InvalidOperationException("Expected metadata rejection."); }
static AppGenerationSnapshot Fixture(string name, string module, int tableId, int pageId, int gridId)
{
    var pk = tableId * 10 + 1;
    var parent = pageId + 10000;
    var list = parent + 1;
    var detail = parent + 2;
    var table = new AppTable { TableId = tableId, TableName = name, PrimaryKeyColumnId = pk, IsStandardGridSource = true };
    AppColumn[] cols = [
        new() { TableId = tableId, ColumnId = pk, ColumnName = "RecordId", DataType = "integer" },
        new() { TableId = tableId, ColumnId = pk+1, ColumnName = "Name", DataType = "text", FieldName = "name", ColumnHeader = "Name", LabelKey = "Name", ControlType = "TXT", IsRequired = true, Length = 150 },
        new() { TableId = tableId, ColumnId = pk+2, ColumnName = "Description", DataType = "text", FieldName = "description", ColumnHeader = "Description", ControlType = "TXT", IsRequired = true },
        new() { TableId = tableId, ColumnId = pk+3, ColumnName = "IsActive", DataType = "boolean", FieldName = "isActive", ColumnHeader = "Active", ControlType = "CHK" },
        new() { TableId = tableId, ColumnId = pk+4, ColumnName = "CreatedUtc", DataType = "datetime" },
        new() { TableId = tableId, ColumnId = pk+5, ColumnName = "HiddenValue", DataType = "text", IsHidden = true }
    ];
    var doc = new DesignerDocument(3, new() { [pageId.ToString()] = "rebuild-fixture-v1" },
        [new(pageId, name, name, module, tableId, true, 1, true)],
        new([new(parent, "Parent", "Parent", "Tab", 1, null, null, false, true)],
            [new(list, "List", "List", "List", 1, null, gridId, true, true), new(detail, "Detail", "Detail", "Detail", 2, 1, null, true, true)]),
        [new(501, "main", "Main", "Form", 1, null, 1, false, true, true)],
        new(cols.Select(c => new DesignerColumn(c.ColumnId, c.TableId)).ToArray()),
        [new(1, "Page", null, pageId, null, null, null, 0, null, null, null, null),
         new(2, "Tab", 1, null, parent, null, null, 0, null, null, null, null),
         new(3, "Tab", 2, null, list, null, null, 0, null, null, null, null),
         new(4, "Tab", 2, null, detail, null, null, 1, null, null, null, null),
         new(5, "Section", 4, null, null, 501, null, 0, 1, 1, 2, 12),
         new(6, "Control", 5, null, null, null, pk+1, 0, 1, 1, 1, 6),
         new(7, "Control", 5, null, null, null, pk+2, 1, 1, 7, 1, 6),
         new(8, "Control", 5, null, null, null, pk+3, 2, 2, 1, 1, 6)],
        [new(1, JsonSerializer.SerializeToElement(new { LayoutUnits = 12 })), new(5, JsonSerializer.SerializeToElement(new { SectionColumns = 12, AutoHeight = true }))], [new(gridId, tableId, pk, detail, 1, "Standard", null)],
        [new(gridId, pk, "Id", 0, true, false, "integer", null, null, null, null, null, false, null, null, null, null),
         new(gridId, pk+1, "Name", 1, false, true, "text", null, null, null, null, null, true, null, null, null, null)],
        [new(gridId+2000, gridId, tableId, null, null)], []);
    return new(new(doc, cols), table);
}
