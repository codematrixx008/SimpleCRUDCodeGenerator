using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Contracts;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Templating;

/// <summary>Shared template values derived from validated capability and model identity.</summary>
internal static class ReviewedModuleContext
{
    public static IReadOnlyDictionary<string, string> Values(ReviewedModuleTemplateModel input)
    {
        var target = input.Registration;
        var model = input.Model;
        var style = target.TemplateStyle ?? throw Invalid();
        var name = TypeScriptLiteralSerializer.Identifier(input.ModuleName);
        var lower = char.ToLowerInvariant(name[0]) + name[1..];
        var key = TypeScriptLiteralSerializer.Identifier(target.ModuleKey);
        var ids = TypeScriptLiteralSerializer.Identifier(target.IdsExport);
        var standard = input.StandardForm is not null;
        var title = standard ? target.Title : TypeScriptLiteralSerializer.Identifier(target.Title);
        var primary = model.EntityFields.SingleOrDefault(f => f.ColumnId == target.RowIdColumnId);
        var recordKey = standard && primary is not null ? TypeScriptLiteralSerializer.Identifier(primary.FieldName) : "id";
        var grid = TypeScriptLiteralSerializer.Identifier(target.GridKey);
        if (target.ModuleName != name || model.ModuleName != name || target.TableId != model.TableId ||
            target.ServerModuleNamespace != input.ServerModuleNamespace || target.PageId <= 0 ||
            target.ListTabId <= 0 || target.DetailTabId <= 0 || style.SearchColumnId <= 0 ||
            (standard ? !model.FormFields.Concat(model.EntityFields).Any(f => f.ColumnId == style.SearchColumnId) || primary is null :
                !model.FormFields.Any(f => f.ColumnId == style.SearchColumnId) ||
                !model.EntityFields.Any(f => f.FieldName == "id" && f.ColumnId == target.RowIdColumnId) ||
                !model.FormFields.Concat(model.EntityFields).Any(f => f.FieldName == "name")))
            throw Invalid();
        var fields = model.FormFields.Select(f => TypeScriptLiteralSerializer.Identifier(f.FieldName)).ToArray();
        if (fields.Distinct(StringComparer.Ordinal).Count() != fields.Length) throw Invalid();
        var fieldsExport = name.ToUpperInvariant() + "_FORM_FIELDS";
        var sectionBinding = $"[{{ id: '{lower}-detail', fields: {fieldsExport} }}]";
        var headerValue = "query.data?.name";
        var patchProjection = $"...{lower}Binding.getFields(next)";
        var createProjection = "values";
        if (input.StandardForm is { } form)
        {
            var sections = form.Sections;
            var placed = sections.SelectMany(s => s.Controls).Select(c => c.FieldName).ToArray();
            if (placed.Length == 0 || placed.Distinct(StringComparer.Ordinal).Count() != placed.Length ||
                placed.Any(field => !fields.Contains(field, StringComparer.Ordinal))) throw Invalid();
            var lines = new System.Text.StringBuilder("[\n");
            foreach (var section in sections)
                lines.Append("    { id: ").Append(TypeScriptLiteralSerializer.Quote(section.Name))
                    .Append(", fields: ").Append(fieldsExport).Append(".filter(field => [")
                    .Append(string.Join(", ", section.Controls.Select(c => TypeScriptLiteralSerializer.Quote(c.FieldName))))
                    .Append("].includes(field.field)) },\n");
            sectionBinding = lines.Append("  ]").ToString();
            var display = model.FormFields.FirstOrDefault(f => f.ColumnId == style.SearchColumnId && f.DataType == "text" && f.WireType != "string[]")
                ?? model.FormFields.FirstOrDefault(f => f.DataType == "text" && f.WireType != "string[]");
            headerValue = display is null ? $"(query.data ? String(query.data.{recordKey}) : undefined)" : $"query.data?.{TypeScriptLiteralSerializer.Identifier(display.FieldName)}";
            // Project supplied form fields through the existing create/edit wrapper.
            var writablePlaced = sections.SelectMany(s => s.Controls).Where(c => c.Writable).ToArray();
            if (writablePlaced.Length == 0) throw Invalid();
            patchProjection = string.Join(", ", writablePlaced.Select(c => $"...(Object.is(record.{c.FieldName}, next.{c.FieldName}) ? {{}} : {{ {c.FieldName}: next.{c.FieldName} }})"));
            createProjection = "{ " + string.Join(", ", writablePlaced.Select(c => $"...(values.{c.FieldName} === undefined ? {{}} : {{ {c.FieldName}: values.{c.FieldName} }})")) + " }";
        }
        var expanded = style.ExpandedFormatting;
        var operations = standard ? RepositoryOperationProfile.StandardCrud : input.RepositoryOperations ?? RepositoryOperationProfile.Full;
        if (standard) operations.ValidateStandardCrud(); else operations.ValidateFull();
        // Page identity selects committed metadata; navigation uses its explicit Parent Tab identity.
        // Reviewed legacy contracts predate this distinction and retain their existing PageId mapping.
        var parentTabId = target.ParentTabId ?? target.PageId;
        var numbers = FormattableString.Invariant($"{lower}: {parentTabId}, {lower}List: {target.ListTabId}, {lower}Detail: {target.DetailTabId}");
        var declaration = style.CompactIds ? $"export const {ids} = {{ {numbers} }} as const;" :
            FormattableString.Invariant($"export const {ids} = {{\n  {lower}: {parentTabId},\n  {lower}List: {target.ListTabId},\n  {lower}Detail: {target.DetailTabId},\n}} as const;");
        return new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["query_operations"] = operations.QueryDeclarations(name),
            ["write_operations"] = operations.WriteDeclarations(name),
            ["use_operation_feedback"] = standard ? "yes" : "",
            ["module_key"] = key, ["title"] = title, ["grid_key"] = grid, ["ids_export"] = ids,
            ["title_literal"] = standard ? TypeScriptLiteralSerializer.Quote(title) : "'" + title + "'",
            ["record_key"] = recordKey,
            ["section_binding"] = sectionBinding,
            ["header_value"] = headerValue,
            ["patch_projection"] = patchProjection,
            ["create_projection"] = createProjection,
            ["create_session_type"] = standard ? $"Partial<{name}FormValues>" : $"{name}FormValues",
            ["toolbar_defaults_import"] = input.ToolbarDefaultsImport is null ? "" :
                "import { crudListToolbarActions, crudDetailToolbarActions } from '" + input.ToolbarDefaultsImport + "';\n",
            ["list_toolbar_actions"] = input.ToolbarDefaultsImport is null ? "" : "      toolbarActionIds: crudListToolbarActions,\n",
            ["detail_toolbar_actions"] = input.ToolbarDefaultsImport is null ? "" : "      toolbarActionIds: crudDetailToolbarActions,\n",
            ["fields_export"] = name.ToUpperInvariant() + "_FORM_FIELDS",
            ["fields_adapter_import"] = input.AdaptersExport is null ? "" : ", " + TypeScriptLiteralSerializer.Identifier(input.AdaptersExport),
            ["field_adapter_binding"] = input.AdaptersExport is null ? "" : "  fieldAdapters: " + TypeScriptLiteralSerializer.Identifier(input.AdaptersExport) + ",\n",
            ["search_column_id"] = style.SearchColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture),
            ["row_id_column_id"] = target.RowIdColumnId.ToString(System.Globalization.CultureInfo.InvariantCulture),
            ["ids_declaration"] = declaration,
            ["api_imports"] = style.ExportOptionsLoader ? "apiRequest, createCrudApi" : "createCrudApi",
            ["options_loader"] = style.ExportOptionsLoader ? $"\nexport function load{name}Options(signal?: AbortSignal) {{\n  const path = '/{key}/options';\n  return apiRequest<{{ items: {name}Entity[] }}>(path, 'GET', undefined, {{ signal }});\n}}" : "",
            ["patch_mutation_types"] = expanded ? $"<\n      {name}Entity,\n      {{ id: number; changes: {name}PatchRequest }}\n    >" : $"<{name}Entity, {{ id: number; changes: {name}PatchRequest }}>" ,
            ["detail_model_import"] = expanded ? $"{{\n  empty{name},\n  type {name}Entity,\n  type {name}FormValues,\n}}" : $"{{ empty{name}, type {name}Entity, type {name}FormValues }}",
            ["field_projection"] = string.Join("\n", fields.Select(f => $"    {f}: record.{f},")),
            ["back_to_list"] = expanded ? $"onClick: () =>\n        void navigateWithinWorkspace({ids}.{lower}, {ids}.{lower}List)," : $"onClick: () => void navigateWithinWorkspace({ids}.{lower}, {ids}.{lower}List),",
            ["edit_context_parameter"] = standard && model.HasRowVersion ? ", context: { expectedVersion?: string }" : "",
            ["edit_revision_guard"] = standard && model.HasRowVersion ? "        const revision = context.expectedVersion;\n        if (!revision) throw new Error('Missing edit revision; reload the record before saving.');\n" : "",
            ["row_version_suffix"] = model.HasRowVersion ? (standard ? ", rowVersion: revision" : ", rowVersion: record.rowVersion") : "",
            ["edit_revision_result"] = standard && model.HasRowVersion ? ", revision: saved.rowVersion" : "",
            ["service_doc"] = style.DetailedContractDocs ? $"/// <summary>Typed {name} write use cases; no HTTP/SQL types.</summary>\n" : "",
            ["query_doc"] = style.DetailedContractDocs ? $"/// <summary>Provider-neutral projected {name} read contract.</summary>" : "/// <summary>Provider-neutral application read contract.</summary>",
            ["write_doc"] = style.DetailedContractDocs ? "/// <summary>\n/// Persistence operations participate in the write executor's single session.\n/// Implementations must not open or commit independent transactions here.\n/// </summary>" : "/// <summary>All coordinated Save operations share the executor's SQL session.</summary>"
        };
    }

    private static GenerationException Invalid() => new("MODULE_TEMPLATE_CONTRACT", "The shared module template requires consistent registered identity, display field and physical model contract.");
}
