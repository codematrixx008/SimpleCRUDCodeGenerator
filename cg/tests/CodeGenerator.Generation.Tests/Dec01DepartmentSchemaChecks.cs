using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Renderers;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Output.Diff;
using CodeGenerator.Api.Templating;
using CodeGenerator.Api.Services.Designer;
using CodeGenerator.Api.Repositories;

internal static class Dec01DepartmentSchemaChecks
{
    public static void Run(string root)
    {
        var server = Path.Combine(root, "Server");
        var fixture = Path.Combine(root, "tests", "fixtures", "dec01-department", "department.snapshot.json");
        var snapshot = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(fixture))
            ?? throw new InvalidOperationException("Department fixture missing.");
        var request = new GenerationRequest(1100, 1102, "dec01-offline-fixture-revision");
        var resolver = new FormSchemaResolver(new TargetContractProvider(server), new FormFieldResolver());
        var validator = new FormSchemaValidator();
        var renderer = new FormSchemaRenderer(new ScribanTemplateEngine(new TemplateRepository(server)),
            new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName)));
        var model = resolver.Resolve(snapshot, request);
        validator.Validate(model);
        validator.ValidateTarget(model.Target);
        Require(model.Target.TableId == 8380, "Department target identity");
        Require(model.Fields.Select(f => f.ColumnId).SequenceEqual(new[] { 83803, 83802, 83804, 83807, 83805 }),
            "Mandatory parent: actual JSX placement order");
        var text = renderer.Render(model);
        Require(text == renderer.Render(model), "Deterministic render");
        var output = Path.Combine(root, "generated", "dec01-native");
        Directory.CreateDirectory(output);
        File.WriteAllText(Path.Combine(output, "department.schema.ts"), text);

        var comparison = new BaselineSourceReader(Path.Combine(root, "baseline", BaselineSourceReader.ArchiveName));
        Require(comparison.ReadDec01DepartmentPreview("client/src/modules/departments/config/department.schema.ts").Content ==
            File.ReadAllText(Path.Combine(root, "tests", "fixtures", "dec01-department", "department.schema.reference.ts")), "Latest schema comparison source");
        Require(comparison.ReadDec01DepartmentPreview("client/src/modules/departments/form/DepartmentDetailForm.tsx").Content ==
            File.ReadAllText(Path.Combine(root, "tests", "fixtures", "dec01-department", "DepartmentDetailForm.reference.tsx")), "Latest form comparison source");
        Reject(() => comparison.ReadDec01DepartmentPreview("server/ptsOffice.Api/Program.cs"), "BASELINE_FILE");
        var temporary = Path.Combine(Path.GetTempPath(), "cg-dec01-preview-" + Guid.NewGuid().ToString("N"));
        try
        {
            Directory.CreateDirectory(Path.Combine(temporary, "dec01"));
            var isolated = new BaselineSourceReader(Path.Combine(temporary, BaselineSourceReader.ArchiveName));
            const string schemaPath = "client/src/modules/departments/config/department.schema.ts";
            Reject(() => isolated.ReadDec01DepartmentPreview(schemaPath), "BASELINE_MISSING");
            File.WriteAllText(Path.Combine(temporary, "dec01", "SmartOffice_Acceptance_Continuation_20261201_Cumulative.zip"), "tampered");
            Reject(() => isolated.ReadDec01DepartmentPreview(schemaPath), "BASELINE_CHANGED");
        }
        finally { Directory.Delete(temporary, true); }

        Reject(() => resolver.Resolve(snapshot with { Columns = [..snapshot.Columns, snapshot.Columns[0]] }, request), "INVALID_LAYOUT");
        Reject(() => resolver.Resolve(snapshot with { Document = snapshot.Document with { AppColumns = new([..snapshot.Document.AppColumns.DbColumns, snapshot.Document.AppColumns.DbColumns[0]]) } }, request), "INVALID_LAYOUT");

        var document = snapshot.Document;
        var layouts = document.AppLayoutMappings;
        FormSchemaSnapshot WithLayouts(CodeGenerator.Api.Models.Designer.DesignerLayout[] rows) =>
            snapshot with { Document = document with { AppLayoutMappings = rows } };
        Reject(() => resolver.Resolve(snapshot, request with { ExpectedRevision = "stale" }), "STALE_REVISION");
        var parent = document.AppTabs.Tabs.Single();
        Require(!parent.IsVisible, "Hidden Parent Tab is still mandatory");
        var visible = snapshot with { Document = document with { AppTabs = document.AppTabs with { Tabs = [parent with { IsVisible = true }] } } };
        Require(renderer.Render(resolver.Resolve(visible, request)) == text, "Parent visibility does not affect schema");
        var direct = WithLayouts(layouts.Select(l => l.LayoutID == 910004 ? l with { ParentLayoutID = 900004 } : l).ToArray());
        Reject(() => resolver.Resolve(direct, request), "INVALID_LAYOUT");
        var unregistered = snapshot with { Document = document with { AppTabs = document.AppTabs with { Tabs = [] } } };
        Reject(() => resolver.Resolve(unregistered, request), "INVALID_LAYOUT");
        var saveValidator = new DesignerSchemaValidator();
        saveValidator.Validate(document);
        saveValidator.Validate(visible.Document);
        RejectSave(() => saveValidator.Validate(direct.Document));
        var emptyPage = document with { AppTabs = new([], []), AppSections = [],
            AppLayoutMappings = layouts.Where(l => l.LayoutType == "Page").ToArray(),
            AppLayoutProperties = document.AppLayoutProperties.Where(p => p.LayoutID == 900004).ToArray() };
        RejectSave(() => saveValidator.Validate(emptyPage));
        Reject(() => resolver.Resolve(WithLayouts(layouts.Select(l => l.LayoutID == 910004 ? l with { ParentLayoutID = 999999 } : l).ToArray()), request), "INVALID_LAYOUT");
        Reject(() => validator.Validate(resolver.Resolve(WithLayouts(layouts.Where(l => l.LayoutType != "Control").ToArray()), request)), "FIELD_COUNT");
        Reject(() => resolver.Resolve(WithLayouts(layouts.Select(l => l.ColumnID == 83803 ? l with { ColumnID = 999999 } : l).ToArray()), request), "INVALID_LAYOUT");
        Reject(() => validator.Validate(resolver.Resolve(WithLayouts(layouts.Select(l => l.ColumnID == 83802 ? l with { ColumnID = 83803 } : l).ToArray()), request)), "MODEL_FIELD");
        var legacy = JsonSerializer.Deserialize<FormSchemaSnapshot>(File.ReadAllText(Path.Combine(root, "tests", "fixtures", "generation", "departments.json")))!;
        var legacyModel = resolver.Resolve(legacy, new GenerationRequest(1, 3, "fixture-revision"));
        validator.Validate(legacyModel);
        Require(renderer.Render(legacyModel) == text, "Nested Designer hierarchy still renders identical Department schema");
        var tsxResolver = new FormTsxResolver(resolver, validator, new FormTsxTargetProvider(server));
        Reject(() => tsxResolver.Resolve(direct, request), "INVALID_LAYOUT");
        Reject(() => tsxResolver.Resolve(unregistered, request), "INVALID_LAYOUT");
        var tsxModel = tsxResolver.Resolve(snapshot, request);
        var tsxRenderer = new FormTsxRenderer(new ScribanTemplateEngine(new TemplateRepository(server)));
        var tsx = tsxRenderer.Render(tsxModel);
        Require(FormTsxRenderer.UsesResponsiveFlow(tsxModel) && FormTsxRenderer.UsesStack(tsxModel.Sections.Single()), "Responsive six-column Department form");
        Require(tsx.Contains("export function DepartmentDetailForm({ disabled = false }: { disabled?: boolean } = {})", StringComparison.Ordinal), "Optional disabled form contract");
        Require(tsx.Split("disabled={disabled}", StringSplitOptions.None).Length - 1 == 5, "All controls receive disabled state");
        File.WriteAllText(Path.Combine(output, "DepartmentDetailForm.tsx"), tsx);
        Console.WriteLine("PASS native Department resolver/renderer, mandatory Parent Tab, hidden/visible parity, rejected flat/missing parent, save guards, stale and invalid layout guards.");
    }

    private static void Require(bool condition, string message)
    {
        if (!condition) throw new InvalidOperationException(message);
    }

    private static void RejectSave(Action action)
    {
        try { action(); }
        catch (MetadataValidationException) { return; }
        throw new InvalidOperationException("Expected invalid save hierarchy.");
    }

    private static void Reject(Action action, string code)
    {
        try { action(); }
        catch (GenerationException ex) when (ex.Code == code) { return; }
        throw new InvalidOperationException("Expected diagnostic " + code);
    }
}
