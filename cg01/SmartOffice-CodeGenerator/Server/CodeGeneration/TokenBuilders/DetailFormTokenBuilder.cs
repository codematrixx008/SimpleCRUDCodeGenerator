using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

// Adopt legacy StandardFormLayout geometry and responsive wrapper technique, not its target/provider graph.
internal static class DetailFormTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, bool independentForm = false)
    {
        tokens.Add("detail_parent_parameter", model.Fields.Any(f => f.WritePolicy?.Parent is not null) ? ", lockParent = false" : "");
        var hasTabs = !independentForm && model.AdditionalDetailTabs is { Length: > 0 };
        tokens.Add("detail_child_context", hasTabs ? "  const activeChildId = useBsPageContext().childId;\n" : "");
        var hasRelated = !independentForm && model.RelatedSections is { Length: > 0 };
        var displayIds = hasRelated ? model.RelatedSections!.Where(p=>p.ParentDisplayColumnId.HasValue).Select(p=>p.ParentDisplayColumnId!.Value).Distinct().OrderBy(id=>id).ToArray() : Array.Empty<int>();
        var displayFields = displayIds.Select(id=>model.Fields.Single(f=>f.ColumnId==id)).ToArray();
        if (displayFields.Any(f=>f.StringArray is not null || f.TypeScriptType is not ("string" or "string | null")))
            throw new InvalidOperationException("CG_REBUILD_SECTION_GRID: Parent display must resolve to a scalar text record field.");
        var hasDisplay = displayFields.Length>0;
        var hasPresentation = !independentForm && model.Fields.Any(f => f.VisibleFormControl && f.IsPersistedPresentation);
        tokens.Add("detail_related_parameter",(hasRelated ? ", savedParentId"+(hasDisplay ? ", savedParentDisplay" : "") : "") + (hasPresentation ? ", record" : ""));
        tokens.Add("detail_related_type",(hasRelated ? "; savedParentId?: number"+(hasDisplay ? "; savedParentDisplay?: Partial<Record<number, string | null>>" : "") : "") + (hasPresentation ? $"; record?: {model.EntityName}Entity" : ""));
        var displayProps = hasDisplay ? " savedParentDisplay={{"+string.Join(", ",displayFields.Select(f=>$"{f.ColumnId}: record.{f.WireName}"))+"}}" : "";
        tokens.Add("detail_saved_parent_prop",(hasRelated ? " savedParentId={record."+model.Fields.Single(f=>f.ColumnId==model.PrimaryKeyColumnId).WireName+"}"+displayProps : "") + (hasPresentation ? " record={record}" : ""));
        var sectionImports = new SortedSet<string>(StringComparer.Ordinal);
        if (hasPresentation) sectionImports.Add($"import type {{ {model.EntityName}Entity }} from '../model/{model.EntityName}Model';");
        if (hasRelated) sectionImports.Add("import { UnavailableOwnerSectionGrid } from '../../../framework/gridById/UnavailableOwnerSectionGrid';");
        var scope = $"cg-{model.ModuleKey}-{model.PageId}";
        var pageContainer = scope + "-page";
        var components = new SortedSet<string>(StringComparer.Ordinal) { "BsFieldScope", "BsPageColumn", "BsPageColumns", "BsSectionForm", "useBsMessages" };
        if (hasTabs) components.Add("useBsPageContext");
        var css = new StringBuilder();
        var body = new StringBuilder();
        var sections = model.FormLayout.Sections.Where(s => s.Visible).ToArray();
        // Standard main forms follow the authoritative AR03 layout contract: contiguous
        // row-major sections use BsPageColumn xl widths. Independent/related popup
        // forms retain their existing container geometry policy. Non-representable
        // placements always retain the exact-geometry fallback.
        var canvasColumns = model.FormLayout.CanvasColumns;
        var outerFlow = GroupedFormLayout.CanFlow(sections.Select(s => s.Geometry), canvasColumns)
            && (!independentForm || sections.All(s => s.Geometry.ColSpan == canvasColumns));
        if (!outerFlow)
        {
            css.AppendLine("/* AR03 exact outer geometry fallback: retain saved tracks and 768px container breakpoint. */");
            css.AppendLine($".{scope} {{ container: {pageContainer} / inline-size; min-width: 0; }}");
            css.AppendLine($".{scope} > .bs-page-columns {{ grid-template-columns: minmax(0, 1fr); }}");
            css.AppendLine($".{scope} > .bs-page-columns > .bs-page-column {{ grid-column: 1 / -1; min-width: 0; }}");
            css.AppendLine($"@container {pageContainer} (min-width: 768px) {{");
            css.AppendLine($"  .{scope} > .bs-page-columns {{ grid-template-columns: {Tracks(model.FormLayout.CanvasColumns)}; }}");
            foreach (var section in model.FormLayout.Sections.Where(s => s.Visible))
                css.AppendLine($"  .{scope} > .bs-page-columns > .{scope}-s{section.LayoutId}-column {{ {Placement(section.Geometry)} }}");
            css.AppendLine("}");
        }
        var fields = model.Fields.ToDictionary(f => f.ColumnId);
        foreach (var section in sections)
        {
            if (hasTabs) body.AppendLine($"          {{activeChildId === {section.ChildTabId} && (<>");
            var outerColumn = outerFlow
                ? GroupedFormLayout.OuterColumn(section.Geometry, canvasColumns)
                : $"<BsPageColumn className=\"{scope}-s{section.LayoutId}-column\">";
            var sectionClass = scope + "-s" + section.LayoutId;
            if (section.Related is {} related)
            {
                var definition=related.Definition;
                var alias="SectionDesign"+definition.DesignPageId;
                sectionImports.Add($"import {{ {definition.ComponentName} as {alias} }} from '../../{definition.ModuleKey}/sections/{definition.ComponentName}';");
                var ownerType=related.OwnerTypeColumnId is int typeId ? " ownerType={{columnId:"+typeId+",wireName:"+Quote(related.OwnerTypeWireName!)+",code:"+Quote(related.EntityTypeCode!)+"}}" : "";
                var ownerDisplay = related.ParentDisplayColumnId is int displayId ? $" ownerName={{savedParentDisplay?.[{displayId}] ?? undefined}}" : "";
                body.AppendLine("          " + outerColumn);
                body.AppendLine("            {savedParentId && Number.isInteger(savedParentId) && savedParentId > 0 && savedParentId <= 2147483647 ? (");
                body.AppendLine($"              <{alias} key={{savedParentId}} parentId={{savedParentId}} relatedColumnId={{{related.RelatedColumnId}}} relatedWireName={Literal(related.RelatedWireName)}{ownerType}{ownerDisplay}");
                body.AppendLine($"                sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}} layoutId={{{section.LayoutId}}} title={{t({Quote(section.Title)},{Quote(section.Title)})}}");
                body.AppendLine($"                editorMode={Literal(related.EditorMode)} allowAdd={{{Bool(related.AllowAdd)}}} allowEdit={{{Bool(related.AllowEdit)}}} allowDelete={{{Bool(related.AllowDelete)}}} collapsible={{{Bool(section.Collapsible)}}} defaultOpen={{{Bool(section.DefaultOpen)}}}/>");
                body.AppendLine("            ) : (");
                body.AppendLine($"              <UnavailableOwnerSectionGrid gridId={{{definition.GridId}}} sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}} title={{t({Quote(section.Title)},{Quote(section.Title)})}}");
                // The authoritative Real Project helper already defaults to collapsible with disabled actions.
                // Emit extensions only when required; workspace preview must verify those capabilities.
                var unavailableCollapse = section.Collapsible ? "" : " collapsible={false}";
                var unavailableActions = related.AllowAdd && related.AllowEdit && related.AllowDelete ? "" :
                    $" sectionMutationVisibility={{{{ add: {Bool(related.AllowAdd)}, edit: {Bool(related.AllowEdit)}, delete: {Bool(related.AllowDelete)} }}}}";
                body.AppendLine($"                defaultOpen={{{Bool(section.DefaultOpen)}}}{unavailableCollapse}{unavailableActions} hasDownloadExports={{{Bool(definition.Dependencies is { Length: > 0 })}}} message={{t({Quote("Save" + model.EntityName + "First")}, {Quote("Save " + model.PageTitle + " first.")})}}/>");
                body.AppendLine("            )}");
                body.AppendLine("          </BsPageColumn>");
                if (hasTabs) body.AppendLine("          </>)}");
                continue;
            }
            var visible = section.Controls.Where(c => fields[c.ColumnId].VisibleFormControl).ToArray();
            var paired = visible.Any(c => c.Geometry.ColSpan * 2 == section.Columns);
            var grouped = GroupedFormLayout.CanFlow(visible.Select(c => c.Geometry), section.Columns);
            var bodyClass = sectionClass + "-fields";
            var sectionContainer = sectionClass + "-container";
            if (!grouped)
            {
                // Exact-geometry fallback for gaps, non-twelfth widths, spans and non-row-major order.
                css.AppendLine($"/* AR03 exact geometry fallback for section placement {section.LayoutId}. */");
                css.AppendLine($".{scope} .{sectionClass} {{ container: {sectionContainer} / inline-size; min-width: 0;{(section.AutoHeight ? " align-self: start;" : "")} }}");
                css.AppendLine($".{scope} .{bodyClass} {{ display: grid; grid-template-columns: minmax(0, 1fr); column-gap: var(--app-paired-column-gap, 12px); }}");
                css.AppendLine($".{scope} .{bodyClass} > * {{ min-width: 0; }}");
                css.AppendLine($"@container {sectionContainer} (min-width: 460px) {{");
                css.AppendLine($"  .{scope} .{bodyClass} {{ grid-template-columns: {Tracks(section.Columns)}; }}");
            }
            if (!outerFlow && section.AutoHeight) css.AppendLine($".{scope} > .bs-page-columns > .{sectionClass}-column {{ align-self: start; }}");
            body.AppendLine("          " + outerColumn);
            body.AppendLine("            <BsSectionForm");
            body.AppendLine($"              title={{t({Quote(section.Title)}, {Quote(section.Title)})}}");
            body.AppendLine($"              sectionId={Literal(section.Name)} appSectionId={{{section.SectionId}}}");
            body.AppendLine($"              collapsible={{{Bool(section.Collapsible)}}} defaultOpen={{{Bool(section.DefaultOpen)}}} keepMounted");
            if (!grouped) body.AppendLine($"              className=\"{sectionClass}\" bodyClassName=\"app-section-fields {bodyClass}\"");
            else body.AppendLine("              bodyClassName=\"app-section-fields\"");
            body.AppendLine("            >");
            if (grouped)
            {
                body.AppendLine("              <BsPageColumns layout=\"grid\" responsive=\"container\"" + (paired ? " pairedLabels" : "") + ">");
                foreach (var group in GroupedFormLayout.Groups(visible, section.Columns))
                {
                    var span = GroupedFormLayout.Span(group[0].Geometry, section.Columns);
                    body.AppendLine($"                <BsPageColumn span={{{span}}}{(paired && span == 12 ? " pairedLabel" : "")}>");
                    foreach (var control in group)
                        body.AppendLine("                  " + Control(fields[control.ColumnId], components, independentForm));
                    body.AppendLine("                </BsPageColumn>");
                }
                body.AppendLine("              </BsPageColumns>");
            }
            else
            {
                foreach (var control in visible)
                {
                    var cls = sectionClass + "-f" + control.LayoutId;
                    var wide = paired && control.Geometry.ColSpan == section.Columns ? " --app-field-label-width: var(--app-paired-wide-label-width);" : "";
                    css.AppendLine($"  .{scope} .{bodyClass} > .{cls} {{ {Placement(control.Geometry)}{wide} }}");
                    body.AppendLine($"              <div className=\"{cls}\">");
                    body.AppendLine("                " + Control(fields[control.ColumnId], components, independentForm));
                    body.AppendLine("              </div>");
                }
                css.AppendLine("}");
            }
            body.AppendLine("            </BsSectionForm>");
            body.AppendLine("          </BsPageColumn>");
            if (hasTabs) body.AppendLine("          </>)}");
        }
        tokens.Add("detail_form_imports", "import { " + string.Join(", ", components) + " } from 'my-bs-controls';" + (sectionImports.Count == 0 ? "" : "\n"+string.Join("\n",sectionImports)));
        tokens.Add("detail_form_scope", scope);
        // A scope element is needed only for generated CSS. Keep the existing
        // independent-form wrapper unchanged; the main form template uses these tokens.
        tokens.Add("detail_form_wrapper_open", css.Length == 0 ? "" : $"<div className=\"{scope}\">");
        tokens.Add("detail_form_wrapper_close", css.Length == 0 ? "" : "</div>");
        tokens.Add("detail_form_styles", css.Length == 0 ? "" : "<style>" + Literal(css.ToString().Replace("\r\n", "\n")) + "</style>");
        tokens.Add("detail_form_sections", body.ToString().TrimEnd());
    }

    private static string Control(GenerationField field, ISet<string> imports, bool independentForm)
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
        if (field.FormReadOnly) disabled = " disabled";
        else if (independentForm && !field.FormDisabled) disabled = $" disabled={{disabled || ownerFields.has({Quote(field.WireName)})}}";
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
    private static string Tracks(int columns) => $"repeat({columns}, minmax(0, 1fr))";
    private static string Placement(FormGeometry g) => $"grid-row: {g.Row} / span {g.RowSpan}; grid-column: {g.Column} / span {g.ColSpan};";
    private static string Quote(string text) => JsonSerializer.Serialize(text);
    private static string Literal(string text) => "{" + Quote(text) + "}";
    private static string Bool(bool value) => value ? "true" : "false";
}
