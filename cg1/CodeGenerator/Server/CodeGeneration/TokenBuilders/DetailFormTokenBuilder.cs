using CodeGenerator.Api.CodeGeneration.Formatting;
using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.CodeGeneration.Engine;
using static CodeGenerator.Api.CodeGeneration.Engine.PartialTemplateId;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Framework component hierarchy only; see the locked FLP-V1 architecture contract.
internal static class DetailFormTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, PartialTemplateRenderer partials, bool independentForm = false)
    {
        var modeSpecific = model.PageModule is { } binding && model.Fields.Any(f => f.FormCandidate &&
            binding.Policy.CreateColumnIds.Contains(f.ColumnId) != binding.Policy.UpdateColumnIds.Contains(f.ColumnId));
        tokens.Add("detail_mode_parameter", modeSpecific ? ", creating = false" : "");
        tokens.Add("detail_mode_type", modeSpecific ? "; creating?: boolean" : "");
        tokens.Add("detail_create_form_prop", modeSpecific ? " creating" : "");
        tokens.Add("detail_parent_parameter", model.Fields.Any(f => f.WritePolicy?.Parent is not null) ? ", lockParent = false" : "");
        var hasTabs = !independentForm && model.AdditionalDetailTabs is { Length: > 0 };
        tokens.Add("detail_child_context", hasTabs ? "  const activeChildId = useBsPageContext().childId;\n" : "");
        var hasRelated = !independentForm && model.RelatedSections is { Length: > 0 };
        var displayIds = hasRelated ? model.RelatedSections!.Where(p=>p.ParentDisplayColumnId.HasValue).Select(p=>p.ParentDisplayColumnId!.Value).Distinct().OrderBy(id=>id).ToArray() : Array.Empty<int>();
        var displayFields = displayIds.Select(id=>model.Fields.Single(f=>f.ColumnId==id)).ToArray();
        if (displayFields.Any(f=>f.StringArray is not null || f.TypeScriptType is not ("string" or "string | null")))
            throw new InvalidOperationException("CG_REBUILD_SECTION_GRID: Parent display must resolve to a scalar text record field.");
        var hasDisplay = displayFields.Length>0;
        var dataEntity = model.PageModule?.DataEntityName ?? model.EntityName;
        var hasPresentation = !independentForm && model.Fields.Any(f => f.VisibleFormControl && f.IsPersistedPresentation);
        tokens.Add("detail_related_parameter",(hasRelated ? ", savedParentId"+(hasDisplay ? ", savedParentDisplay" : "") : "") + (hasPresentation ? ", record" : ""));
        tokens.Add("detail_related_type",(hasRelated ? "; savedParentId?: number"+(hasDisplay ? "; savedParentDisplay?: Partial<Record<number, string | null>>" : "") : "") + (hasPresentation ? $"; record?: {dataEntity}Entity" : ""));
        var displayProps = hasDisplay ? " savedParentDisplay={{"+string.Join(", ",displayFields.Select(f=>$"{f.ColumnId}: record.{f.WireName}"))+"}}" : "";
        tokens.Add("detail_saved_parent_prop",(hasRelated ? " savedParentId={record."+model.Fields.Single(f=>f.ColumnId==model.PrimaryKeyColumnId).WireName+"}"+displayProps : "") + (hasPresentation ? " record={record}" : ""));
        var sectionImports = new SortedSet<string>(StringComparer.Ordinal);
        if (hasPresentation) sectionImports.Add($"import type {{ {dataEntity}Entity }} from '../model/{dataEntity}Model';");
        if (hasRelated) sectionImports.Add("import { UnavailableOwnerSectionGrid } from '../../../framework/gridById/UnavailableOwnerSectionGrid';");
        var components = new SortedSet<string>(StringComparer.Ordinal) { "BsFieldScope", "BsPageColumn", "BsPageColumns", "BsSectionForm", "useBsMessages" };
        if (hasTabs) components.Add("useBsPageContext");
        var body = new IndentedCodeBuilder(2);
        var sections = model.FormLayout.Sections.Where(s => s.Visible).ToArray();
        var canvasColumns = model.FormLayout.CanvasColumns;
        var fields = model.Fields.ToDictionary(f => f.ColumnId);
        // Each child tab has independent coordinates and its own component hierarchy.
        foreach (var surface in sections.GroupBy(s => hasTabs ? s.ChildTabId ?? 0 : 0))
        {
            var rows = GroupedFormLayout.Plan(surface, canvasColumns, s => s.Geometry, s => s.LayoutId,
                $"Page {model.PageId}, child tab {surface.Key}");
            var grid = RenderGrid(rows, RenderSection, independentForm, false, partials);
            body.AppendBlock(hasTabs ? partials.Render(ChildTab, ("tab_id", surface.Key),
                ("body", CodeIndentation.Rebase(grid, 2))) : grid);
        }
        string RenderSection(FormSectionPlacement section)
        {
            if (section.Related is {} related)
            {
                var definition=related.Definition;
                var alias="SectionDesign"+definition.DesignPageId;
                sectionImports.Add($"import {{ {definition.ComponentName} as {alias} }} from '../../{definition.ModuleKey}/sections/{definition.ComponentName}';");
                var ownerType=related.OwnerTypeColumnId is int typeId ? " ownerType={{columnId:"+typeId+",wireName:"+Quote(related.OwnerTypeWireName!)+",code:"+Quote(related.EntityTypeCode!)+"}}" : "";
                var ownerDisplay = related.ParentDisplayColumnId is int displayId ? $" ownerName={{savedParentDisplay?.[{displayId}] ?? undefined}}" : "";
                // Existing host helper defaults and mutation visibility remain unchanged.
                var unavailableCollapse = section.Collapsible ? "" : " collapsible={false}";
                var unavailableActions = related.AllowAdd && related.AllowEdit && related.AllowDelete ? "" :
                    $" sectionMutationVisibility={{{{ add: {Bool(related.AllowAdd)}, edit: {Bool(related.AllowEdit)}, delete: {Bool(related.AllowDelete)} }}}}";
                return partials.Render(RelatedSection,
                    ("alias", alias), ("related_column", Expression(related.RelatedColumnId)),
                    ("related_wire", Literal(related.RelatedWireName)), ("owner_type", ownerType), ("owner_display", ownerDisplay),
                    ("section_name", Literal(section.Name)), ("section_id", Expression(section.SectionId)),
                    ("layout_id", Expression(section.LayoutId)), ("title_expression", Translate(section.Title, section.Title, false)),
                    ("editor_mode", Literal(related.EditorMode)), ("allow_add", Expression(related.AllowAdd)),
                    ("allow_edit", Expression(related.AllowEdit)), ("allow_delete", Expression(related.AllowDelete)),
                    ("collapsible", Expression(section.Collapsible)), ("default_open", Expression(section.DefaultOpen)),
                    ("grid_id", Expression(definition.GridId)), ("unavailable_collapse", unavailableCollapse),
                    ("unavailable_actions", unavailableActions), ("has_downloads", Expression(definition.Dependencies is { Length: > 0 })),
                    ("unavailable_message", Translate("Save" + model.EntityName + "First", "Save " + model.PageTitle + " first.")));
            }
            var visible = section.Controls.Where(c => fields[c.ColumnId].VisibleFormControl).ToArray();
            var paired = visible.Any(c => c.Geometry.ColSpan * 2 == section.Columns);
            var rows = GroupedFormLayout.Plan(visible, section.Columns, c => c.Geometry, c => c.LayoutId,
                $"Page {model.PageId}, section {section.LayoutId}", combineVerticalControls: true);
            var grid = RenderGrid(rows, control => Control(fields[control.ColumnId], components, independentForm,
                model.PageModule?.Policy ?? (independentForm ? model.SharedWritePolicy : null), partials), true, paired, partials);
            return partials.Render(SectionForm, ("title_expression", Translate(section.Title, section.Title)),
                ("section_name", Literal(section.Name)), ("section_id", Expression(section.SectionId)),
                ("collapsible", Expression(section.Collapsible)), ("default_open", Expression(section.DefaultOpen)),
                ("controls", CodeIndentation.Rebase(grid, 2)));
        }
        tokens.Add("detail_form_imports", "import { " + string.Join(", ", components) + " } from 'my-bs-controls';" + (sectionImports.Count == 0 ? "" : "\n"+string.Join("\n",sectionImports)));
        tokens.Add("detail_form_sections", CodeIndentation.Rebase(body.ToString(), independentForm ? 10 : 6));
    }

    // A partial non-final row is explicitly grouped in a full-width column, so the
    // next logical row cannot auto-pack into its unused trailing tracks.
    private static string RenderGrid<T>(GroupedFormLayout.Row<T>[] rows, Func<T, string> render,
        bool container, bool paired, PartialTemplateRenderer partials)
    {
        string Columns(string children) => partials.Render(PageColumns,
            ("responsive_prop", container ? " responsive=\"container\"" : ""),
            ("paired_prop", paired ? " pairedLabels" : ""), ("body", children));
        string Column(string prop, int span, bool pairedLabel, string children) => partials.Render(PageColumn,
            ("span_prop", prop), ("span_expression", Expression(span)),
            ("paired_prop", pairedLabel ? " pairedLabel" : ""), ("body", children));
        static string Indented(string value) => string.IsNullOrEmpty(value) ? "" : CodeIndentation.Rebase(value, 2) + "\n";
        var body = new IndentedCodeBuilder(2);
        using (body.IndentScope())
        {
            for (var i = 0; i < rows.Length; i++)
            {
                var row = rows[i];
                var explicitRow = i < rows.Length - 1 && row.Columns.Sum(c => c.Span) < 12;
                var columns = new IndentedCodeBuilder(2);
                foreach (var column in row.Columns)
                {
                    var prop = container || column.Span == 12 ? "span" : "xl";
                    var children = column.Rows.Length > 0
                        ? RenderGrid(column.Rows, render, container, paired, partials)
                        : string.Join("\n", column.Items.Select(render));
                    columns.AppendBlock(Column(prop, column.Span, paired && column.Span == 12, Indented(children)));
                }
                body.AppendBlock(explicitRow
                    ? Column("span", 12, false, Indented(Columns(Indented(columns.ToString()))))
                    : columns.ToString());
            }
        }
        return Columns(body.ToString());
    }

    private static string Control(GenerationField field, ISet<string> imports, bool independentForm, ModuleWritePolicy? policy, PartialTemplateRenderer partials)
    {
        if (field.FormSchema is not { } schema || !schema.TryGetValue("ControlType", out var type))
            return partials.Render(ReviewControl, ("message", Literal("Review required: " + field.PropertyName)));
        if (field.IsPersistedPresentation)
        {
            var presentationComponent = type switch
            {
                "DAT" => "BsDateInputControl", "TIM" => "BsTimeInputControl", "DTM" => "BsDateTimeInputControl", _ => "BsInputControl"
            };
            imports.Add(presentationComponent);
            var presentationLabel = (string)schema["ColumnHeader"];
            var presentationLabelKey = schema.TryGetValue("LabelKey", out var presentationKey) ? (string)presentationKey : presentationLabel;
            var alias = type is "ROV" ? " controlType=\"ROV\"" : "";
            var kind = type is "DTM" && schema.TryGetValue("ValueKind", out var valueKind) ? $" valueKind={Literal((string)valueKind)}" : "";
            return partials.Render(PersistedControl, ("component", presentationComponent), ("field_name", Literal(field.WireName)),
                ("alias_prop", alias), ("kind_prop", kind), ("label_expression", Translate(presentationLabelKey, presentationLabel)),
                ("wire_name", field.WireName), ("disabled_prop", field.FormDisabled ? " disabled" : ""));
        }
        var component = (type as string) switch
        {
            "TXT" or "PWD" or "EML" or "TEL" or "URL" or "SRH" or "ROV" => "BsInputControl",
            "TXA" or "JSE" => "BsTextAreaControl", "CHK" or "SWT" => "BsCheckboxControl",
            "DRP" or "DDL" or "MCB" or "MSL" => "BsDropdownControl", "NUM" or "SPN" or "DEC" or "CUR" or "PCT" => "BsNumberInputControl",
            "DAT" => "BsDateInputControl", "TIM" => "BsTimeInputControl", "DTM" => "BsDateTimeInputControl",
            "CMB" or "CHS" or "GCB" => "BsComboboxControl", "RTE" => "BsRichTextEditor",
            "LKP" or "ELK" => "BsEntityLookupControl", "RAD" => "BsRadioButtonControl",
            _ => throw new InvalidOperationException("Unmapped supported schema control: " + type)
        };
        if (field.ExactNumber is not null) component = "BsExactNumberInputControl";
        imports.Add(component);
        var disabled = field.FormDisabled ? " disabled" : " disabled={disabled}";
        if (field.WritePolicy?.Parent is not null && !field.FormDisabled) disabled = " disabled={disabled || lockParent}";
        // The common BS schema exposes IsReadOnly; for nonwritable controls also disable mutation at component level.
        if (policy is not null && field.FormCandidate && !field.FormDisabled && !field.FormReadOnly)
        {
            var create = policy.CreateColumnIds.Contains(field.ColumnId);
            var update = policy.UpdateColumnIds.Contains(field.ColumnId);
            if (create != update)
                disabled = " disabled={disabled" + (field.WritePolicy?.Parent is not null ? " || lockParent" : "") + (create ? " || !creating}" : " || creating}");
        }
        if (field.FormReadOnly) disabled = " disabled";
        else if (independentForm && !field.FormDisabled && policy is null) disabled = $" disabled={{disabled || ownerFields.has({Quote(field.WireName)})}}";
        else if (independentForm && !field.FormDisabled)
        {
            disabled = disabled.Replace("!creating", "mode !== 'add'", StringComparison.Ordinal).Replace("creating", "mode === 'add'", StringComparison.Ordinal);
            disabled = disabled[..^1] + $" || ownerFields.has({Quote(field.WireName)})}}";
        }
        if (component != "BsRadioButtonControl") return partials.Render(FieldControl, ("component", component),
            ("field_name", Literal(field.WireName)), ("disabled_prop", disabled));
        imports.Add("BsFieldWrapper");
        var label = (string)schema["ColumnHeader"];
        var labelKey = schema.TryGetValue("LabelKey", out var key) ? (string)key : label;
        var translated = $"{{t({Quote(labelKey)}, {Quote(label)})}}";
        var choices = ((JsonElement)schema["Options"]).EnumerateArray().Select(option =>
        {
            var value = option.ValueKind == JsonValueKind.String ? option : option.GetProperty("Value");
            var text = option.ValueKind == JsonValueKind.Object && option.TryGetProperty("Label", out var l) ? l.GetString()! : value.ToString();
            var optionKey = option.ValueKind == JsonValueKind.Object && option.TryGetProperty("LabelKey", out var k) ? k.GetString()! : text;
            var optionDisabled = option.ValueKind == JsonValueKind.Object && option.TryGetProperty("Disabled", out var d) && d.GetBoolean();
            return partials.Render(RadioOption, ("field_name", Literal(field.WireName)), ("value_expression", "{" + value.GetRawText() + "}"),
                ("label_expression", Translate(optionKey, text)), ("disabled_prop", optionDisabled ? " disabled" : disabled));
        });
        return partials.Render(RadioGroup, ("field_name", Literal(field.WireName)), ("label_expression", translated),
            ("choices", CodeIndentation.Rebase(string.Join("\n", choices), 4)));
    }
    private static string Translate(string key, string label, bool space = true) => "{t(" + Quote(key) + (space ? ", " : ",") + Quote(label) + ")}";
    private static string Expression(int value) => "{" + value.ToString(System.Globalization.CultureInfo.InvariantCulture) + "}";
    private static string Expression(bool value) => "{" + Bool(value) + "}";
    private static string Quote(string text) => JsonSerializer.Serialize(text);
    private static string Literal(string text) => "{" + Quote(text) + "}";
    private static string Bool(bool value) => value ? "true" : "false";
}
