using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Templating;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class FormTsxRenderer(ITemplateEngine engine) : IArtifactRenderer<FormTsxGenerationModel>
{
    public string Render(FormTsxGenerationModel model, CancellationToken cancellationToken = default) =>
        engine.Render("react.form-tsx", CreateContext(model), cancellationToken);

    public static bool UsesResponsiveFlow(FormTsxGenerationModel model) => model.Standard || model.Sections.Count == 1 &&
        model.Sections[0].Geometry is { Row: 1, Column: 1 } g && (g.RowSpan == 1 || model.Sections[0].AutoHeight) && g.ColSpan * 12 % model.CanvasColumns == 0;

    public static bool UsesStack(FormSectionPlacement section) => section.Controls.Select((c, i) =>
        c.Geometry == new FormGeometry(i + 1, 1, 1, section.Columns)).All(x => x);

    internal static string ComponentParameters(FormTsxTargetContract target) => target.SupportsDisabled
        ? "{ disabled = false }: { disabled?: boolean } = {}"
        : "";

    private static string Literal(string value) => "{" + TypeScriptLiteralSerializer.Quote(value) + "}";
    private static string Placement(FormGeometry g) => $"gridRow: '{g.Row} / span {g.RowSpan}', gridColumn: '{g.Column} / span {g.ColSpan}'";
    private static string Tracks(int columns) => $"repeat({columns}, minmax(0, 1fr))";
    private static string Flag(string name, bool value) => value ? name : name + "={false}";

    public static FormTsxTemplateModel CreateContext(FormTsxGenerationModel model)
    {
        if (model.Standard) return StandardFormLayout.Create(model);
        var flow = UsesResponsiveFlow(model);
        var components = model.Sections.SelectMany(s => s.Controls).Select(c => c.Component)
            .Concat(new[] { "BsFieldScope", "BsSectionForm", "useBsMessages" })
            .Concat(model.Sections.SelectMany(s => s.Controls).Any(c => c.RadioOptions is not null) ? new[] { "BsFieldWrapper" } : Array.Empty<string>())
            .Concat(flow ? new[] { "BsPageColumns", "BsPageColumn" } : Array.Empty<string>())
            .Distinct(StringComparer.Ordinal).OrderBy(x => x, StringComparer.Ordinal);
        var imports = "import {\n" + string.Join("\n", components.Select(c => "  " + c + ",")) + "\n} from 'my-bs-controls';";
        if (model.Sections.Any(s => s.UseBaselineIdentity))
            imports += "\nimport { getSectionMetadata } from '../../../app/metadata/applicationMetadata';";
        imports = model.PlannedImports is { } planned ? TypeScriptImportResolver.Render(planned) :
            $"import {{ {model.Target.SchemaExport} }} from {TypeScriptLiteralSerializer.Quote(model.SchemaImport)};\n" + imports;
        var layoutOpen = flow ? "<BsPageColumns layout=\"grid\">" :
            $"<div style={{{{ display: 'grid', gridTemplateColumns: '{Tracks(model.CanvasColumns)}', gap: '12px', alignItems: 'start' }}}}>";
        var sections = new List<FormTsxSectionTemplateModel>();
        foreach (var section in model.Sections)
        {
            var stack = UsesStack(section);
            var props = new List<string>
            {
                $"title={{t({TypeScriptLiteralSerializer.Quote(section.TitleKey)}, {TypeScriptLiteralSerializer.Quote(section.Title)})}}",
                "sectionId=" + Literal(section.Name),
                section.UseBaselineIdentity ? "{...getSectionMetadata(" + TypeScriptLiteralSerializer.Quote(section.Name) + ")}" :
                    $"appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}}",
                Flag("collapsible", section.Collapsible), Flag("defaultOpen", section.DefaultOpen), "keepMounted", "bodyClassName=\"app-section-fields\""
            };
            if (!flow) props.Add("style={{ " + Placement(section.Geometry) + ", minWidth: 0 }}");
            if (!stack) props.Add("bodyStyle={{ gridTemplateColumns: '" + Tracks(section.Columns) + "' }}");
            var controls = section.Controls.Select(c =>
            {
                var disabled = model.Target.SupportsDisabled ? " disabled={disabled}" : "";
                var tag = $"<{c.Component} fieldName={Literal(c.FieldName)}{disabled} />";
                if (c.RadioOptions is { } radio)
                {
                    var label = c.Label ?? c.FieldName;
                    var translated = "{t(" + TypeScriptLiteralSerializer.Quote(c.LabelKey ?? label) + ", " + TypeScriptLiteralSerializer.Quote(label) + ")}";
                    var choices = radio.Select(option =>
                        $"<BsRadioButtonControl fieldName={Literal(c.FieldName)} value={{{TypeScriptLiteralSerializer.Render(option.Value)}}} label={{t({TypeScriptLiteralSerializer.Quote(option.LabelKey ?? option.Label)}, {TypeScriptLiteralSerializer.Quote(option.Label)})}}{(option.Disabled ? " disabled" : disabled)} />");
                    tag = $"<BsFieldWrapper fieldName={Literal(c.FieldName)} label={translated}><div className=\"bs-field-options\" role=\"radiogroup\" aria-label={translated}>{string.Join("", choices)}</div></BsFieldWrapper>";
                }
                return stack ? tag : "<div style={{ " + Placement(c.Geometry) + ", minWidth: 0 }} >" + tag + "</div>";
            }).ToArray();
            sections.Add(new(flow ? $"<BsPageColumn xl={{{section.Geometry.ColSpan * 12 / model.CanvasColumns}}}>" : "",
                flow ? "</BsPageColumn>" : "", string.Join("\n              ", props), controls));
        }
        return new(imports, TypeScriptLiteralSerializer.Quote(model.SchemaImport), model.Target.SchemaExport,
            model.Target.ComponentName, ComponentParameters(model.Target), layoutOpen, flow ? "</BsPageColumns>" : "</div>", sections);
    }
}
