using System.Text;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Renderers;

/// <summary>Committed module geometry composed with existing BS columns, sections and controls.</summary>
internal static class StandardFormLayout
{
    private static string Literal(string text) => "{" + TypeScriptLiteralSerializer.Quote(text) + "}";
    private static string Tracks(int columns) => $"repeat({columns}, minmax(0, 1fr))";
    private static string Flag(string name, bool value) => value ? name : name + "={false}";

    internal static FormTsxTemplateModel Create(FormTsxGenerationModel model)
    {
        var scope = "gmg-" + model.Target.ComponentName;
        var pageContainer = scope + "-page";
        var sectionContainer = scope + "-section";
        var css = new StringBuilder();
        css.AppendLine($".{scope} {{ container: {pageContainer} / inline-size; min-width: 0; }}");
        css.AppendLine($".{scope} > .bs-page-columns {{ grid-template-columns: minmax(0, 1fr); }}");
        css.AppendLine($".{scope} > .bs-page-columns > .bs-page-column {{ grid-column: 1 / -1; }}");
        var sections = new List<FormTsxSectionTemplateModel>();
        for (var index = 0; index < model.Sections.Count; index++)
        {
            var section = model.Sections[index];
            var sectionClass = scope + "-s" + index;
            var bodyClass = sectionClass + "-fields";
            css.AppendLine($".{scope} .{sectionClass} {{ container: {sectionContainer} / inline-size; }}");
            css.AppendLine($".{scope} .{bodyClass} {{ display: grid; grid-template-columns: minmax(0, 1fr); column-gap: var(--app-paired-column-gap, 12px); }}");
            css.AppendLine($".{scope} .{bodyClass} > * {{ min-width: 0; }}");
            css.AppendLine($"@container {pageContainer} (min-width: 768px) {{");
            css.AppendLine($"  .{scope} > .bs-page-columns {{ grid-template-columns: {Tracks(model.CanvasColumns)}; }}");
            css.AppendLine($"  .{scope} > .bs-page-columns > .{sectionClass}-column {{ grid-row: {section.Geometry.Row} / span {section.Geometry.RowSpan}; grid-column: {section.Geometry.Column} / span {section.Geometry.ColSpan}; }}");
            css.AppendLine("}");
            css.AppendLine($"@container {sectionContainer} (min-width: 460px) {{");
            css.AppendLine($"  .{scope} .{bodyClass} {{ grid-template-columns: {Tracks(section.Columns)}; }}");
            var paired = section.Controls.Any(c => c.Geometry.ColSpan * 2 == section.Columns);
            var controls = new List<string>();
            for (var fieldIndex = 0; fieldIndex < section.Controls.Count; fieldIndex++)
            {
                var control = section.Controls[fieldIndex];
                var fieldClass = sectionClass + "-f" + fieldIndex;
                var g = control.Geometry;
                var label = paired && g.ColSpan == section.Columns && !control.Vertical
                    ? " --app-field-label-width: var(--app-paired-wide-label-width);" : "";
                css.AppendLine($"  .{scope} .{bodyClass} > .{fieldClass} {{ grid-row: {g.Row} / span {g.RowSpan}; grid-column: {g.Column} / span {g.ColSpan};{label} }}");
                controls.Add($"<div className=\"{fieldClass}\">{Control(model, control)}</div>");
            }
            css.AppendLine("}");
            var props = new[] {
                $"title={{t({TypeScriptLiteralSerializer.Quote(section.TitleKey)}, {TypeScriptLiteralSerializer.Quote(section.Title)})}}",
                "sectionId=" + Literal(section.Name), $"appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}}",
                Flag("collapsible", section.Collapsible), Flag("defaultOpen", section.DefaultOpen), "keepMounted",
                $"className=\"{sectionClass}\"", $"bodyClassName=\"app-section-fields {bodyClass}\""
            };
            sections.Add(new($"<BsPageColumn className=\"{sectionClass}-column\">", "</BsPageColumn>", string.Join("\n              ", props), controls));
        }
        var components = model.Sections.SelectMany(s => s.Controls).Select(c => c.Component)
            .Concat(new[] { "BsFieldScope", "BsSectionForm", "BsPageColumns", "BsPageColumn", "useBsMessages" })
            .Concat(model.Sections.SelectMany(s => s.Controls).Any(c => c.RadioOptions is not null) ? new[] { "BsFieldWrapper" } : Array.Empty<string>())
            .Distinct(StringComparer.Ordinal).OrderBy(x => x, StringComparer.Ordinal);
        var imports = model.PlannedImports is { } planned ? TypeScriptImportResolver.Render(planned) :
            $"import {{ {model.Target.SchemaExport} }} from {TypeScriptLiteralSerializer.Quote(model.SchemaImport)};\n" +
            "import {\n" + string.Join("\n", components.Select(c => "  " + c + ",")) + "\n} from 'my-bs-controls';";
        return new(imports, TypeScriptLiteralSerializer.Quote(model.SchemaImport), model.Target.SchemaExport,
            model.Target.ComponentName, FormTsxRenderer.ComponentParameters(model.Target), $"<div className=\"{scope}\"><BsPageColumns layout=\"grid\">",
            "</BsPageColumns></div>", sections, "<style>{" + TypeScriptLiteralSerializer.Quote(css.ToString()) + "}</style>\n      ");
    }

    private static string Control(FormTsxGenerationModel model, FormControlPlacement control)
    {
        var disabled = model.Target.SupportsDisabled ? " disabled={disabled}" : "";
        if (control.RadioOptions is not { } options) return $"<{control.Component} fieldName={Literal(control.FieldName)}{disabled} />";
        var label = control.Label ?? control.FieldName;
        var translated = "{t(" + TypeScriptLiteralSerializer.Quote(control.LabelKey ?? label) + ", " + TypeScriptLiteralSerializer.Quote(label) + ")}";
        var choices = options.Select(option =>
            $"<BsRadioButtonControl fieldName={Literal(control.FieldName)} value={{{TypeScriptLiteralSerializer.Render(option.Value)}}} label={{t({TypeScriptLiteralSerializer.Quote(option.LabelKey ?? option.Label)}, {TypeScriptLiteralSerializer.Quote(option.Label)})}}{(option.Disabled ? " disabled" : disabled)} />");
        return $"<BsFieldWrapper fieldName={Literal(control.FieldName)} label={translated}><div className=\"bs-field-options\" role=\"radiogroup\" aria-label={translated}>{string.Join("", choices)}</div></BsFieldWrapper>";
    }
}
