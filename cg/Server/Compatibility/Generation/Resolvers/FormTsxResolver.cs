using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Generation.Validators;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

public sealed class FormTsxResolver(FormSchemaResolver schemaResolver, FormSchemaValidator schemaValidator,
    FormTsxTargetProvider targets)
{
    public FormTsxGenerationModel Resolve(FormSchemaSnapshot snapshot, GenerationRequest request, ResolvedModuleContract? standard = null)
    {
        // Reuse exactly the same committed hierarchy, identity and field contract; no schema file generation is required.
        var schema = standard is null ? schemaResolver.Resolve(snapshot, request) : schemaResolver.Resolve(snapshot, request, standard.FormSchema);
        var target = standard?.FormTsx ?? targets.Resolve(schema.Target.SchemaExport);
        if (target.SchemaExport != schema.Target.SchemaExport) throw Invalid("Resolved form/schema mismatch.");
        schemaValidator.Validate(schema);
        var d = snapshot.Document;
        var root = d.AppLayoutMappings.Single(p => p.PageID == request.PageId && p.LayoutType == "Page");
        var child = d.AppLayoutMappings.Single(p => p.TabID == request.ChildTabId && p.LayoutType == "Tab");
        var settings = d.AppLayoutProperties.ToDictionary(p => p.LayoutID, p => p.Settings);
        var width = ReadInt(settings, root.LayoutID, "LayoutUnits", 8);
        if (width is not (8 or 12)) throw Invalid("Unsupported outer canvas width.");
        var byColumn = schema.Fields.ToDictionary(f => f.ColumnId);
        IEnumerable<DesignerLayout> Children(int id) => d.AppLayoutMappings.Where(p => p.ParentLayoutID == id)
            .OrderBy(p => p.PositionIndex ?? 0).ThenBy(p => p.LayoutID);
        var sections = new List<FormSectionPlacement>();
        var sectionNames = new HashSet<string>(StringComparer.Ordinal);
        foreach (var placement in Children(child.LayoutID))
        {
            var section = d.AppSections.Single(s => s.SectionID == placement.SectionID);
            if (section.SectionType != "Form" || !section.IsVisible || section.GridID is not null)
                throw Invalid("Grid, hidden and related-module sections require a reviewed composition contract.");
            if (d.ToolbarActions.Any(a => a.ChildTabId == request.ChildTabId && a.SectionId == section.SectionName))
                throw Invalid("Section-specific toolbar actions require a reviewed composition contract.");
            if (!sectionNames.Add(section.SectionName) || string.IsNullOrWhiteSpace(section.SectionName) || string.IsNullOrWhiteSpace(section.SectionTitle))
                throw Invalid("Section name and title must be nonempty and unique.");
            var innerWidth = ReadInt(settings, placement.LayoutID, "SectionColumns", width);
            if (innerWidth is < 1 or > 12) throw Invalid("Unsupported inner canvas width.");
            var controls = new List<FormControlPlacement>();
            foreach (var row in Children(placement.LayoutID))
            {
                if (row.LayoutType != "Control" || row.ColumnID is not int columnId || !byColumn.TryGetValue(columnId, out var field))
                    throw Invalid("Unbound or unreviewed control cannot be emitted in this form.");
                if (field.Properties.Any(p => p.Name == "IsHidden" && p.Value is TsBoolean { Value: true }))
                    throw Invalid("Hidden control requires a reviewed layout contract.");
                var alias = (field.Properties.SingleOrDefault(p => p.Name == "ControlType")?.Value as TsString)?.Value;
                var radio = standard is not null && alias == "RAD" ? RadioOptions(field) : null;
                string? Text(string property) => (field.Properties.SingleOrDefault(p => p.Name == property)?.Value as TsString)?.Value;
                controls.Add(new(field.FieldName, standard is null ? ComponentFor(alias) : StandardComponentFor(alias, field), Geometry(row, innerWidth),
                    alias != "ROV" && !field.Properties.Any(p => (p.Name is "IsReadOnly" or "IsDisabled" or "IsHidden") && p.Value is TsBoolean { Value: true }),
                    radio, radio is null ? null : Text("ColumnHeader"), radio is null ? null : Text("LabelKey"), Text("Layout") == "vertical"));
            }
            if (controls.Count == 0) throw Invalid("Empty form section is not supported.");
            CheckOverlap(controls.Select(c => c.Geometry));
            var baselineIdentity = standard is null && section.SectionName == target.SectionName && section.SectionID == target.SectionId && placement.LayoutID == target.LayoutId;
            sections.Add(new(section.SectionID, placement.LayoutID, section.SectionName, section.SectionTitle,
                section.SectionTitle == target.Title ? target.TitleKey : section.SectionTitle,
                baselineIdentity, section.IsCollapsible, section.DefaultExpanded, ReadAutoHeight(settings, placement.LayoutID), innerWidth, Geometry(placement, width), controls));
        }
        if (sections.Count == 0 || sections.Sum(s => s.Controls.Count) != schema.Fields.Count)
            throw Invalid("The selected layout must account for every resolved form field exactly once.");
        CheckOverlap(sections.Select(s => s.Geometry));
        var schemaFile = Path.GetFileNameWithoutExtension(schema.Target.RelativePath);
        if (!schema.Target.RelativePath.StartsWith(target.RelativePath[..target.RelativePath.LastIndexOf("/form/", StringComparison.Ordinal)] + "/config/", StringComparison.Ordinal))
            throw Invalid("Form and schema are not in the same reviewed module.");
        return new(target, "../config/" + schemaFile, width, sections, Standard: standard is not null);
    }

    // These bindings use existing BS component families; special upload/lookup/radio/range
    // dependencies must be reviewed before rendering rather than fabricating callbacks.
    private static string StandardComponentFor(string? alias, FormFieldGenerationModel field) => alias switch
    {
        "TXT" or "PWD" or "EML" or "TEL" or "URL" or "SRH" or "ROV" => "BsInputControl",
        "TXA" or "JSE" => "BsTextAreaControl",
        "CHK" or "SWT" => "BsCheckboxControl",
        "RAD" => "BsRadioButtonControl",
        "DRP" or "DDL" or "MCB" or "MSL" => "BsDropdownControl",
        "LKP" or "ELK" or "CLK" when field.Properties.Any(p => p.Name == "SourceKey") => "BsEntityLookupControl",
        "CMB" or "GCB" or "CHS" or "TZP" => "BsComboboxControl",
        "NUM" or "DEC" or "CUR" or "PCT" when field.Properties.Any(p => p.Name == "ExactNumber") => "BsExactNumberInputControl",
        "NUM" or "SPN" or "DEC" or "CUR" or "PCT" => "BsNumberInputControl",
        "RTE" => "BsRichTextEditor",
        "DAT" => "BsDateInputControl",
        "TIM" => "BsTimeInputControl",
        "DTM" => "BsDateTimeInputControl",
        _ => throw Invalid($"Control alias {alias} requires its existing specialized binding contract before standard preview.")
    };

    private static IReadOnlyList<FormRadioOption> RadioOptions(FormFieldGenerationModel field)
    {
        if (field.Properties.SingleOrDefault(p => p.Name == "Options")?.Value is not TsArray options || options.Values.Count == 0)
            throw Invalid("Radio controls require nonempty static options in the existing schema.");
        return options.Values.Select(option =>
        {
            if (option is TsString text) return new FormRadioOption(text, text.Value, null, false);
            if (option is not TsObject item) throw Invalid("Invalid radio option.");
            TsValue? Get(string name) => item.Properties.SingleOrDefault(p => p.Name == name)?.Value;
            var value = Get("Value") ?? throw Invalid("Missing radio option value.");
            var label = (Get("Label") as TsString)?.Value ?? (value is TsString st ? st.Value : ((TsNumber)value).Value);
            return new FormRadioOption(value, label, (Get("LabelKey") as TsString)?.Value, Get("Disabled") is TsBoolean { Value: true });
        }).ToArray();
    }
    private static string ComponentFor(string? alias) => alias switch
    {
        "TXT" => "BsInputControl",
        "CHK" => "BsCheckboxControl",
        "DRP" or "DDL" or "MCB" => "BsDropdownControl",
        _ => throw Invalid($"Control alias {alias} is not yet reviewed for Form TSX generation.")
    };
    private static int ReadInt(Dictionary<int, JsonElement> settings, int id, string key, int fallback)
    {
        if (!settings.TryGetValue(id, out var config) || !config.TryGetProperty(key, out var value)) return fallback;
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var result)) throw Invalid($"Invalid {key}.");
        return result;
    }
    private static bool ReadAutoHeight(Dictionary<int, JsonElement> settings, int id)
    {
        if (!settings.TryGetValue(id, out var config) || !config.TryGetProperty("AutoHeight", out var value)) return false;
        if (value.ValueKind is not (JsonValueKind.True or JsonValueKind.False)) throw Invalid("Invalid AutoHeight setting.");
        return value.GetBoolean();
    }
    private static FormGeometry Geometry(DesignerLayout row, int width)
    {
        // The SQL serializer is one-based; do not reinterpret missing/legacy geometry.
        if (row.RowNo is not int r || row.ColumnNo is not int c || row.RowSpan is not int rs || row.ColSpan is not int cs ||
            r < 1 || r > 1000 || c < 1 || c > width || rs < 1 || rs > 1000 || cs < 1 || cs > width - c + 1 || r + rs > 1001)
            throw Invalid("Missing or invalid one-based geometry. Open the design and Final Save its explicit layout first.");
        return new(r, c, rs, cs);
    }
    private static void CheckOverlap(IEnumerable<FormGeometry> items)
    {
        var occupied = new HashSet<(int Row, int Column)>();
        foreach (var g in items)
            for (var r = g.Row; r < g.Row + g.RowSpan; r++)
                for (var c = g.Column; c < g.Column + g.ColSpan; c++)
                    if (!occupied.Add((r, c))) throw Invalid("Overlapping layout placements cannot be emitted safely.");
    }
    private static GenerationException Invalid(string message) => new("FORM_TSX_LAYOUT", message);
}
