using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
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
        var dataEntity = model.PageModule?.DataEntityName ?? model.EntityName;
        var dataKey = model.PageModule?.DataEntityKey ?? model.EntityKey;
        var canCreate = model.PageModule?.CanCreate ?? true;
        var isModulePage = model.PageModule is not null;
        var formType = dataEntity + "FormValues";
        tokens.Add("data_entity_name", dataEntity);
        tokens.Add("data_entity_key", dataKey);
        tokens.Add("page_ids_path", isModulePage ? "../ids/" + model.EntityKey : "../ids");
        tokens.Add("nav_key", model.PageModule?.RouteKey ?? model.ModuleKey);
        tokens.Add("nav_package_path", isModulePage ? "../../../../packages" : "../../../packages");
        tokens.Add("nav_framework_path", isModulePage ? "../../../framework" : "../../framework");
        tokens.Add("nav_ids_path", isModulePage ? "../ids/" + model.EntityKey : "./ids");
        tokens.Add("nav_pages_path", isModulePage ? "../pages" : "./pages");
        tokens.Add("nav_records_loader", isModulePage ? $"() => Promise.resolve({model.EntityKey}Records)" : $"() => import('./data/{model.EntityKey}.route').then((module) => module.{model.EntityKey}Records)");
        tokens.Add("nav_action_import", canCreate ? "" : "import { ActionId } from 'my-bs-controls';\n");
        tokens.Add("nav_list_actions", canCreate ? "crudListToolbarActions" : "crudListToolbarActions.filter(id => id !== ActionId.Add)");
        tokens.Add("nav_requires_record", canCreate ? "false" : "true");
        tokens.Add("nav_allows_create", canCreate ? "true" : "false");
        tokens.Add("list_start_add", canCreate ? $"void navigateWithinWorkspace({model.EntityName.ToUpperInvariant()}_IDS.{model.EntityKey}, {model.EntityName.ToUpperInvariant()}_IDS.{model.EntityKey}Detail, null)" : "undefined");
        tokens.Add("list_add_command", canCreate ? "        add: startAdd,\n" : "");
        tokens.Add("list_add_prop", canCreate ? "      onAdd={page.startAdd}\n" : "");
        tokens.Add("detail_create_constant", canCreate ? "" : "const CAN_CREATE = false;\n\n");
        tokens.Add("detail_create_render", canCreate ? $"<Create{model.EntityName} />" : $"CAN_CREATE ? <Create{model.EntityName} /> : <p role=\"alert\">{{t('RecordRequired', 'Select an existing record. This Page does not contain all required create fields.')}}</p>");
        var writable = model.Fields.Where(f => f.FormCandidate).Select(f => JsonSerializer.Serialize(f.WireName)).ToArray();
        var writeFormType = model.Fields.Any(f => f.FormSchema is not null && !f.FormCandidate)
            ? $"Pick<{formType}, {(writable.Length == 0 ? "never" : string.Join(" | ", writable))}>" : formType;
        tokens.Add("create_write_form_type", writeFormType);
        tokens.Add("patch_write_form_type", writeFormType);
        var rowVersion = model.Fields.SingleOrDefault(f => f.SqlIsRowVersion == true);
        var initial = model.Fields.Where(f => f.FormCandidate && (model.PageModule is null || model.PageModule.Policy.CreateColumnIds.Contains(f.ColumnId)))
            .Select(f => f.StringArray is not null ? $"{f.WireName}: []" : f.SqlDefaultExpression is not null
                ? (FormInitialValues.TryLiteral(f.DataType, f.SqlDataType, f.SqlDefaultExpression, out var value) ? $"{f.WireName}: {value}" : null)
                : f.ValueAdapterKey == "NullableNumericOption" ||
                    (f.SqlIsNullable == true && f.FormSchema is not null &&
                     f.FormSchema.TryGetValue("EmptyValue", out var empty) && empty is null)
                    ? $"{f.WireName}: null" : null)
            .Where(x => x is not null);
        var initialValues = string.Join(", ", initial);
        tokens.Add("initial_values", initialValues);
        tokens.Add("hook_model_import", isModulePage
            ? $"import type {{ {dataEntity}CreateFormValues, {dataEntity}CreateRequest, {dataEntity}Entity, {dataEntity}FormValues, {dataEntity}PatchRequest }} from '../model/{dataEntity}Model';"
            : $"import {{ empty{dataEntity}, type {dataEntity}CreateFormValues, type {dataEntity}CreateRequest,\n  type {dataEntity}Entity, type {dataEntity}FormValues }} from '../model/{dataEntity}Model';");
        tokens.Add("hook_initial_declaration", isModulePage ? $"\nfunction empty{model.EntityName}(): {dataEntity}CreateFormValues {{\n  return {{ {initialValues} }};\n}}\n" : "");
        tokens.Add("hook_patch_projection_type", isModulePage ? (rowVersion is null ? dataEntity + "PatchRequest" : $"Omit<{dataEntity}PatchRequest, '{rowVersion.WireName}'>") : dataEntity + "CreateRequest");
        tokens.Add("detail_record_source", rowVersion is null || rowVersion.WireName == "recordVersion" ? "record" : $"{{ ...record, recordVersion: record.{rowVersion.WireName} ?? undefined }}");
        tokens.Add("patch_concurrency", rowVersion is null ? "" : $" & {{ {rowVersion.WireName}: string }}");
        tokens.Add("parent_tab_id", model.ParentTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("list_tab_id", model.ListTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("detail_tab_id", model.DetailTabId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("additional_detail_tabs", string.Join("\n", (model.AdditionalDetailTabs ?? []).Select(tab =>
            $"    {{ id: {tab.TabId}, routeKey: 'tab-{tab.TabId}', label: {JsonSerializer.Serialize(tab.Title)}, labelKey: {JsonSerializer.Serialize(tab.Name)}, access: {{ view: {tab.Visible.ToString().ToLowerInvariant()} }}, kind: 'details', toolbarActionIds: crudDetailToolbarActions, componentId: '{model.EntityKey}.tab-{tab.TabId}', requiresRecord: {(!canCreate).ToString().ToLowerInvariant()}, allowsCreate: {canCreate.ToString().ToLowerInvariant()}, useSingleListSelection: true, panelClassName: 'bs-page-panel--flush', load: () => import('{(isModulePage ? "../pages" : "./pages")}/{model.EntityName}Detail') }},")));
        tokens.Add("grid_id", model.GridId.ToString(CultureInfo.InvariantCulture));
        tokens.Add("grid_key", model.GridKey);
        tokens.Add("query_grid_import", "import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';\n");
        tokens.Add("query_grid_declaration", $"const grid = {{ type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.{model.GridKey}) }};");
        tokens.Add("query_grid_tags", "grid");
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
        string ValidationSource(IEnumerable<string> tests)
        {
            var all = tests.ToArray();
            return schemaName + (all.Length == 0 ? "" : ".filter(field => " + string.Join(" && ", all) + ")");
        }
        string Allowed(IEnumerable<int> ids) => "(" + JsonSerializer.Serialize(model.Fields.Where(f => f.FormCandidate && ids.Contains(f.ColumnId)).Select(f => f.WireName).ToArray()) + " as readonly string[]).includes(field.ColumnName)";
        var editPredicates = model.PageModule is { } binding ? predicates.Append(Allowed(binding.Policy.UpdateColumnIds)) : predicates;
        tokens.Add("schema_validation_source", ValidationSource(editPredicates));
        var patterns = model.Fields.Where(f => f.FormSchema is not null && !f.IsPersistedPresentation && f.WritePolicy?.Pattern is not null).ToArray();
        tokens.Add("schema_validation_import", patterns.Length == 0 ? "" : "import { rule } from 'my-bs-controls';");
        tokens.Add("schema_validation_overrides", patterns.Length == 0 ? "" : ", {\n" + string.Join(",\n", patterns.Select(f => "  " + f.WireName + ": [rule('pattern', { pattern: new RegExp(" + JsonSerializer.Serialize(f.WritePolicy!.Pattern) + ") }, 'Value does not match the registered pattern.')]") ) + "\n}");
        var createFields = model.EntityName.ToUpperInvariant() + "_CREATE_FIELDS";
        tokens.Add("schema_create_fields_export", model.PageModule is { } pageBinding
            ? $"export const {createFields} =\n  schemaToFieldDefinitions<{formType}>({ValidationSource(predicates.Append(Allowed(pageBinding.Policy.CreateColumnIds)))}{tokens["schema_validation_overrides"]});\n"
            : "");
        tokens.Add("hook_create_schema_import", isModulePage ? ", " + createFields : "");
        tokens.Add("hook_create_schema", isModulePage ? createFields : model.EntityName.ToUpperInvariant() + "_FORM_FIELDS");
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
    internal static void BuildSharedData(GenerationMetadata model, IReadOnlyList<int> committedGridIds, IDictionary<string, string> tokens)
    {
        var policy = model.SharedWritePolicy ?? throw new InvalidOperationException("MPM: a reviewed shared module policy is required.");
        if (committedGridIds.Count == 0 || committedGridIds.Any(id => id <= 0) || committedGridIds.Distinct().Count() != committedGridIds.Count)
            throw new InvalidOperationException("MPM: committed distinct GridIDs are required for shared query invalidation.");
        Build(model, tokens);
        // A shared data model has no Page-specific presentation/default state. Any Page may
        // bind the registered entity fields, but only operation-allowed fields are requests.
        tokens["form_fields"] = string.Join("\n", model.Fields.Select(f => $"  {f.WireName}?: {f.TypeScriptType};"));
        string Pick(IEnumerable<int> ids)
        {
            var keys = ids.Order().Select(id => JsonSerializer.Serialize(model.Fields.Single(f => f.ColumnId == id && f.FormCandidate).WireName)).ToArray();
            return $"Pick<{model.EntityName}Entity, {(keys.Length == 0 ? "never" : string.Join(" | ", keys))}>";
        }
        tokens["create_write_form_type"] = Pick(policy.CreateColumnIds);
        tokens["patch_write_form_type"] = Pick(policy.UpdateColumnIds);
        // A later Page renderer supplies its own selected create defaults. Never seed omitted
        // fields from another Page or from the union of module-writable fields.
        tokens["initial_values"] = "";
        // Numeric IDs come from the same committed membership snapshot as the contract.
        // Invalidating a not-yet-published sibling's tag is harmless; it does not publish it.
        tokens["query_grid_import"] = "";
        tokens["query_grid_declaration"] = "const grids = [" + string.Join(", ", committedGridIds.Order().Select(id => id.ToString(CultureInfo.InvariantCulture))) + "].map(id => ({ type: 'GridById' as const, id: String(id) }));";
        tokens["query_grid_tags"] = "...grids";
    }

}
