using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Framework component hierarchy only; see the locked FLP-V1 architecture contract.
internal static class DetailFormTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, bool independentForm = false)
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
        var body = new StringBuilder();
        var sections = model.FormLayout.Sections.Where(s => s.Visible).ToArray();
        var canvasColumns = model.FormLayout.CanvasColumns;
        var fields = model.Fields.ToDictionary(f => f.ColumnId);
        // Each child tab has independent coordinates and its own component hierarchy.
        foreach (var surface in sections.GroupBy(s => hasTabs ? s.ChildTabId ?? 0 : 0))
        {
            var rows = GroupedFormLayout.Plan(surface, canvasColumns, s => s.Geometry, s => s.LayoutId,
                $"Page {model.PageId}, child tab {surface.Key}");
            if (hasTabs) body.AppendLine($"      {{activeChildId === {surface.Key} && (");
            AppendGrid(body, rows, RenderSection, hasTabs ? 8 : 6, independentForm, false);
            if (hasTabs) body.AppendLine("      )}");
        }
        string RenderSection(FormSectionPlacement section)
        {
            var content = new StringBuilder();
            if (section.Related is {} related)
            {
                var definition=related.Definition;
                var alias="SectionDesign"+definition.DesignPageId;
                sectionImports.Add($"import {{ {definition.ComponentName} as {alias} }} from '../../{definition.ModuleKey}/sections/{definition.ComponentName}';");
                var ownerType=related.OwnerTypeColumnId is int typeId ? " ownerType={{columnId:"+typeId+",wireName:"+Quote(related.OwnerTypeWireName!)+",code:"+Quote(related.EntityTypeCode!)+"}}" : "";
                var ownerDisplay = related.ParentDisplayColumnId is int displayId ? $" ownerName={{savedParentDisplay?.[{displayId}] ?? undefined}}" : "";
                content.AppendLine("{savedParentId && Number.isInteger(savedParentId) && savedParentId > 0 && savedParentId <= 2147483647 ? (");
                content.AppendLine($"  <{alias} key={{savedParentId}} parentId={{savedParentId}} relatedColumnId={{{related.RelatedColumnId}}} relatedWireName={Literal(related.RelatedWireName)}{ownerType}{ownerDisplay}");
                content.AppendLine($"    sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}} title={{t({Quote(section.Title)},{Quote(section.Title)})}}");
                content.AppendLine($"    editorMode={Literal(related.EditorMode)} allowAdd={{{Bool(related.AllowAdd)}}} allowEdit={{{Bool(related.AllowEdit)}}} allowDelete={{{Bool(related.AllowDelete)}}} collapsible={{{Bool(section.Collapsible)}}} defaultOpen={{{Bool(section.DefaultOpen)}}}/>");
                content.AppendLine(") : (");
                content.AppendLine($"  <UnavailableOwnerSectionGrid gridId={{{definition.GridId}}} sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}} title={{t({Quote(section.Title)},{Quote(section.Title)})}}");
                // The authoritative Real Project helper already defaults to collapsible with disabled actions.
                // Emit extensions only when required; workspace preview must verify those capabilities.
                var unavailableCollapse = section.Collapsible ? "" : " collapsible={false}";
                var unavailableActions = related.AllowAdd && related.AllowEdit && related.AllowDelete ? "" :
                    $" sectionMutationVisibility={{{{ add: {Bool(related.AllowAdd)}, edit: {Bool(related.AllowEdit)}, delete: {Bool(related.AllowDelete)} }}}}";
                content.AppendLine($"    defaultOpen={{{Bool(section.DefaultOpen)}}}{unavailableCollapse}{unavailableActions} hasDownloadExports={{{Bool(definition.Dependencies is { Length: > 0 })}}} message={{t({Quote("Save" + model.EntityName + "First")}, {Quote("Save " + model.PageTitle + " first.")})}}/>");
                content.AppendLine(")}");
                return content.ToString();
            }
            var visible = section.Controls.Where(c => fields[c.ColumnId].VisibleFormControl).ToArray();
            var paired = visible.Any(c => c.Geometry.ColSpan * 2 == section.Columns);
            var rows = GroupedFormLayout.Plan(visible, section.Columns, c => c.Geometry, c => c.LayoutId,
                $"Page {model.PageId}, section {section.LayoutId}", combineVerticalControls: true);
            content.AppendLine("<BsSectionForm");
            content.AppendLine($"  title={{t({Quote(section.Title)}, {Quote(section.Title)})}}");
            content.AppendLine($"  sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}}");
            content.AppendLine($"  collapsible={{{Bool(section.Collapsible)}}} defaultOpen={{{Bool(section.DefaultOpen)}}} keepMounted");
            content.AppendLine("  bodyClassName=\"app-section-fields\"");
            content.AppendLine(">");
            AppendGrid(content, rows, control => Control(fields[control.ColumnId], components, independentForm, model.PageModule?.Policy ?? (independentForm ? model.SharedWritePolicy : null)), 2, true, paired);
            content.AppendLine("</BsSectionForm>");
            return content.ToString();
        }
        tokens.Add("detail_form_imports", "import { " + string.Join(", ", components) + " } from 'my-bs-controls';" + (sectionImports.Count == 0 ? "" : "\n"+string.Join("\n",sectionImports)));
        tokens.Add("detail_form_sections", body.ToString().TrimEnd());
    }

    // A partial non-final row is explicitly grouped in a full-width column, so the
    // next logical row cannot auto-pack into its unused trailing tracks.
    private static void AppendGrid<T>(StringBuilder body, GroupedFormLayout.Row<T>[] rows,
        Func<T, string> render, int indent, bool container, bool paired)
    {
        void Line(int n, string text) => body.Append(' ', n).AppendLine(text);
        var opening = "<BsPageColumns layout=\"grid\"" + (container ? " responsive=\"container\"" : "") + (paired ? " pairedLabels" : "") + ">";
        Line(indent, opening);
        for (var i = 0; i < rows.Length; i++)
        {
            var row = rows[i];
            var explicitRow = i < rows.Length - 1 && row.Columns.Sum(c => c.Span) < 12;
            var columnIndent = indent + 2;
            if (explicitRow)
            {
                Line(columnIndent, "<BsPageColumn span={12}>");
                Line(columnIndent + 2, opening);
                columnIndent += 4;
            }
            foreach (var column in row.Columns)
            {
                var prop = container || column.Span == 12 ? "span" : "xl";
                Line(columnIndent, $"<BsPageColumn {prop}={{{column.Span}}}{(paired && column.Span == 12 ? " pairedLabel" : "")}>");
                if (column.Rows.Length > 0)
                    AppendGrid(body, column.Rows, render, columnIndent + 2, container, paired);
                else
                    foreach (var item in column.Items)
                        foreach (var line in render(item).TrimEnd().Replace("\r\n", "\n").Split('\n'))
                            Line(columnIndent + 2, line);
                Line(columnIndent, "</BsPageColumn>");
            }
            if (explicitRow)
            {
                Line(columnIndent - 2, "</BsPageColumns>");
                Line(columnIndent - 4, "</BsPageColumn>");
            }
        }
        Line(indent, "</BsPageColumns>");
    }

    private static string Control(GenerationField field, ISet<string> imports, bool independentForm, ModuleWritePolicy? policy)
    {
        if (field.FormSchema is not { } schema || !schema.TryGetValue("ControlType", out var type))
            return $"<p role=\"note\">{Literal("Review required: " + field.PropertyName)}</p>";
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
            return $"<{presentationComponent} fieldName={Literal(field.WireName)}{alias}{kind} label={{t({Quote(presentationLabelKey)}, {Quote(presentationLabel)})}} validationRegistration=\"presentation\" value={{record?.{field.WireName} == null ? '' : String(record.{field.WireName})}} readOnly clearable={{false}}{(field.FormDisabled ? " disabled" : "")} />";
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
        if (component != "BsRadioButtonControl") return $"<{component} fieldName={Literal(field.WireName)}{disabled} />";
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
            return $"<BsRadioButtonControl fieldName={Literal(field.WireName)} value={{{value.GetRawText()}}} label={{t({Quote(optionKey)}, {Quote(text)})}}{(optionDisabled ? " disabled" : disabled)} />";
        });
        return $"<BsFieldWrapper fieldName={Literal(field.WireName)} label={translated}><div className=\"bs-field-options\" role=\"radiogroup\" aria-label={translated}>{string.Join("", choices)}</div></BsFieldWrapper>";
    }
    private static string Quote(string text) => JsonSerializer.Serialize(text);
    private static string Literal(string text) => "{" + Quote(text) + "}";
    private static string Bool(bool value) => value ? "true" : "false";
}
