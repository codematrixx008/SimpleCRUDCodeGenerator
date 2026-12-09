using System.Text;
using System.Text.Json;
using System.Globalization;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

public static class ReactTokenBuilder
{
    public static void Build(GenerationMetadata model, IDictionary<string, string> tokens)
    {
        static string Properties(IEnumerable<GenerationField> fields, bool optional = false)
        {
            var result = new StringBuilder();
            foreach (var field in fields) result.Append("  ").Append(field.WireName).Append(optional ? "?: " : ": ").Append(field.TypeScriptType).AppendLine(";");
            return result.ToString().TrimEnd();
        }
        tokens.Add("form_fields", Properties(model.Fields.Where(f => f.FormSchema is not null), optional: true));
        tokens.Add("entity_fields", Properties(model.Fields));
        // Visible readonly fields are part of the form binding but not request contracts.
        var formType = model.EntityName + "FormValues";
        var writable = model.Fields.Where(f => f.FormCandidate).Select(f => JsonSerializer.Serialize(f.WireName)).ToArray();
        tokens.Add("write_form_type", model.Fields.Any(f => f.FormSchema is not null && !f.FormCandidate)
            ? $"Pick<{formType}, {(writable.Length == 0 ? "never" : string.Join(" | ", writable))}>" : formType);
        var rowVersion = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var initial = model.Fields.Where(f => f.FormCandidate)
            .Select(f => f.StringArray is not null ? $"{f.WireName}: []" : f.SqlDefaultExpression is not null
                ? (FormInitialValues.TryLiteral(f.DataType, f.SqlDataType, f.SqlDefaultExpression, out var value) ? $"{f.WireName}: {value}" : null)
                : f.ValueAdapterKey == "NullableNumericOption" ||
                    (f.SqlIsNullable == true && f.FormSchema is not null &&
                     f.FormSchema.TryGetValue("EmptyValue", out var empty) && empty is null)
                    ? $"{f.WireName}: null" : null)
            .Where(x => x is not null);
        tokens.Add("initial_values", string.Join(", ", initial));
        tokens.Add("detail_record_source", rowVersion is null || rowVersion.WireName == "recordVersion" ? "record" : $"{{ ...record, recordVersion: record.{rowVersion.WireName} ?? undefined }}");
        tokens.Add("patch_concurrency", rowVersion is null ? "" : $" & {{ {rowVersion.WireName}: string }}");
        tokens.Add("parent_tab_id", model.ParentTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("list_tab_id", model.ListTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("detail_tab_id", model.DetailTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("additional_detail_tabs", string.Join("\n", (model.AdditionalDetailTabs ?? []).Select(tab =>
            $"    {{ id: {tab.TabId}, routeKey: 'tab-{tab.TabId}', label: {JsonSerializer.Serialize(tab.Title)}, labelKey: {JsonSerializer.Serialize(tab.Name)}, access: {{ view: {tab.Visible.ToString().ToLowerInvariant()} }}, kind: 'details', toolbarActionIds: crudDetailToolbarActions, componentId: '{model.EntityKey}.tab-{tab.TabId}', requiresRecord: false, allowsCreate: true, useSingleListSelection: true, panelClassName: 'bs-page-panel--flush', load: () => import('./pages/{model.EntityName}Detail') }},")));
        tokens.Add("grid_id", model.GridId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("grid_key", model.GridKey);
        tokens.Add("grid_search_columns", string.Join(", ", model.SearchColumnIds.Select(id => id.ToString(CultureInfo.InvariantCulture))));
        tokens.Add("page_title_json", JsonSerializer.Serialize(model.PageTitle));
        // The parent tab caption describes the record/module; the page title is the grid/collection caption.
        tokens.Add("module_title_json", JsonSerializer.Serialize(string.IsNullOrWhiteSpace(model.ParentTabTitle) ? model.PageTitle : model.ParentTabTitle));
        tokens.Add("page_label_key_json", JsonSerializer.Serialize(model.PageLabelKey));
        tokens.Add("primary_key_wire", model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId).WireName);
        tokens.Add("deleted_message_json", JsonSerializer.Serialize("{{count}} record(s) deleted."));
        tokens.Add("partial_delete_message_json", JsonSerializer.Serialize("{{done}} deleted; {{remaining}} not deleted. {{message}}"));
        var schema = new StringBuilder();
        foreach (var field in model.Fields.Where(f => f.FormSchema is not null).OrderBy(f => f.FormOrder))
            schema.Append("  ").Append(JsonSerializer.Serialize(field.FormSchema)).AppendLine(",");
        tokens.Add("schema_fields", schema.ToString().TrimEnd());
        var schemaName = model.EntityName.ToUpperInvariant() + "_FORM_SCHEMA";
        var hasPresentation = model.Fields.Any(f => f.FormSchema?.GetValueOrDefault("ControlType") is "ROV");
        var hasTemporalPresentation = model.Fields.Any(f => f.IsPersistedPresentation && f.FormSchema?.GetValueOrDefault("ControlType") is ("DAT" or "TIM" or "DTM"));
        var predicates = new List<string>();
        if (hasPresentation) predicates.Add("field.ControlType !== 'ROV'");
        if (hasTemporalPresentation) predicates.Add("!(field.IsReadOnly && (field.ControlType === 'DAT' || field.ControlType === 'TIM' || field.ControlType === 'DTM'))");
        tokens.Add("schema_validation_source", schemaName + (predicates.Count == 0 ? "" : ".filter(field => " + string.Join(" && ", predicates) + ")"));
        var patterns = model.Fields.Where(f => f.FormSchema is not null && !f.IsPersistedPresentation && f.WritePolicy?.Pattern is not null).ToArray();
        tokens.Add("schema_validation_import", patterns.Length == 0 ? "" : "import { rule } from 'my-bs-controls';");
        tokens.Add("schema_validation_overrides", patterns.Length == 0 ? "" : ", {\n" + string.Join(",\n", patterns.Select(f => "  " + f.WireName + ": [rule('pattern', { pattern: new RegExp(" + JsonSerializer.Serialize(f.WritePolicy!.Pattern) + ") }, 'Value does not match the registered pattern.')]") ) + "\n}");
        var adapters = model.Fields.Where(f => f.FormSchema is not null && f.ValueAdapterKey == "NullableNumericOption").ToArray();
        var adapterName = model.EntityName.ToUpperInvariant() + "_FIELD_ADAPTERS";
        var booleanRadios = model.Fields.Where(f => f.FormSchema?.GetValueOrDefault("ControlType") is "RAD" && f.DataType == "boolean").ToArray();
        var hasNumericAdapters = adapters.Length > 0;
        var hasBooleanAdapters = booleanRadios.Length > 0;
        var hasAdapters = hasNumericAdapters || hasBooleanAdapters;
        tokens.Add("schema_adapter_imports", hasAdapters ? ", type BsFormFieldAdapters" + (hasNumericAdapters ? ", bsNullableNumericOptionAdapter" : "") : "");
        // Create uses Partial<FormValues>, edit uses FormValues. The wider input
        // signature handles undefined without weakening the numeric/null output.
        tokens.Add("schema_adapter_export", hasAdapters ?
            (hasNumericAdapters ? "\nconst numericOptionAdapter = {\n  ...bsNullableNumericOptionAdapter,\n  toControl: (value: number | null | undefined) => bsNullableNumericOptionAdapter.toControl!(value ?? null),\n};\n" : "") +
            (hasBooleanAdapters ? "\nconst nullableBooleanRadioAdapter = {\n  toControl: (value: boolean | null | undefined): string => value == null ? 'null' : String(value),\n  fromControl: (value: unknown): boolean | null => {\n    if (value === 'true') return true;\n    if (value === 'false') return false;\n    if (value === 'null') return null;\n    throw new Error('Invalid boolean radio option');\n  },\n};\n" : "") +
            $"export const {adapterName} = {{\n" + string.Join("\n", adapters.Select(f => $"  {f.WireName}: numericOptionAdapter,").Concat(booleanRadios.Select(f => $"  {f.WireName}: nullableBooleanRadioAdapter,"))) +
            $"\n}} satisfies BsFormFieldAdapters<{formType}>;\n" : "");
        tokens.Add("hook_adapter_import", hasAdapters ? ", " + adapterName : "");
        tokens.Add("hook_adapter_binding", hasAdapters ? $"  fieldAdapters: {adapterName},\n" : "");
        tokens.Add("detail_adapter_import", hasAdapters ? $"import {{ {adapterName} }} from '../config/{model.EntityKey}.schema';\n" : "");
        tokens.Add("detail_adapter_prop", hasAdapters ? $"        fieldAdapters={{{adapterName}}}\n" : "");
    }
}
