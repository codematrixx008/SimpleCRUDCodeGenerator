using CodeGenerator.Api.Generation.Resolvers;
using System.Globalization;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using Scriban;
using Scriban.Runtime;

namespace CodeGenerator.Api.Templating;

public static class TemplateContextFactory
{
    public static TemplateContext Create<TModel>(TModel input)
    {
        if (input is SqlTemplateModel sql)
        {
            var sqlContext = new ScriptObject();
            sqlContext.SetValue("table_name", sql.TableName, true);
            sqlContext.SetValue("definitions", string.Join(",\n", sql.Definitions.Select(definition => "    " + definition)), true);
            sqlContext.SetValue("statements", string.Join("\n", sql.Statements.Select(statement => "    " + statement)), true);
            return CreateContext(sqlContext);
        }
        if (input is RegistrationTemplateModel registration)
        {
            var registrationContext = new ScriptObject();
            registrationContext.SetValue("imports", registration.Imports, true);
            registrationContext.SetValue("statements", registration.Statements, true);
            registrationContext.SetValue("actions", registration.Actions, true);
            return CreateContext(registrationContext);
        }
        if (input is ReviewedModuleTemplateModel reviewed)
        {
            var reviewedContext = new ScriptObject();
            reviewedContext.SetValue("module_name", TypeScriptLiteralSerializer.Identifier(reviewed.ModuleName), true);
            reviewedContext.SetValue("module_lower", char.ToLowerInvariant(reviewed.ModuleName[0]) + reviewed.ModuleName[1..], true);
            reviewedContext.SetValue("server_module_namespace", TypeScriptLiteralSerializer.Identifier(reviewed.ServerModuleNamespace), true);
            reviewedContext.SetValue("namespace", reviewed.Namespace, true);
            foreach (var entry in ReviewedModuleContext.Values(reviewed)) reviewedContext.SetValue(entry.Key, entry.Value, true);
            if (reviewed.SimplePhysical is not null)
                foreach (var entry in SimpleMasterDataContext.Values(reviewed)) reviewedContext.SetValue(entry.Key, entry.Value, true);
            if (reviewed.StandardBackend is not null)
                foreach (var entry in StandardBackendContext.Values(reviewed.StandardBackend)) reviewedContext.SetValue(entry.Key, entry.Value, true);
            var imports = new ScriptObject();
            foreach (var entry in reviewed.Imports) imports.SetValue(entry.Key, entry.Value, true);
            reviewedContext.SetValue("imports", imports, true);
            var limits = new ScriptObject();
            foreach (var entry in reviewed.Limits) limits.SetValue(entry.Key, entry.Value, true);
            reviewedContext.SetValue("limits", limits, true);
            return CreateContext(reviewedContext);
        }
        if (input is ReactDetailGenerationModel detail)
        {
            var detailContext = new ScriptObject();
            detailContext.SetValue("imports", TypeScriptImportResolver.Render(detail.PlannedImports ?? throw new GenerationException("PLAN_REQUIRED", "Detail page requires a resolved file plan.")), true);
            detailContext.SetValue("use_operation_feedback", detail.Standard ? "yes" : "", true);
            detailContext.SetValue("module_name", TypeScriptLiteralSerializer.Identifier(detail.ModuleName), true);
            detailContext.SetValue("binding_name", TypeScriptLiteralSerializer.Identifier(detail.BindingName), true);
            detailContext.SetValue("binding_expression", "{" + detail.BindingName + "}", true);
            detailContext.SetValue("section_name", detail.SectionName, true);
            detailContext.SetValue("record_key", TypeScriptLiteralSerializer.Identifier(detail.RecordKey), true);
            detailContext.SetValue("field_adapter_prop", detail.AdaptersExport is null ? "" : "        fieldAdapters={" + TypeScriptLiteralSerializer.Identifier(detail.AdaptersExport) + "}\n", true);
            detailContext.SetValue("source_binding", detail.Standard && detail.HasRowVersion ? "{{ kind: 'supplied', value: { ...record, ...{ recordVersion: record.rowVersion } } }}" : "{{ kind: 'supplied', value: record }}", true);
            return CreateContext(detailContext);
        }
        if (input is ReactListGenerationModel list)
        {
            var listContext = new ScriptObject();
            listContext.SetValue("imports", TypeScriptImportResolver.Render(list.PlannedImports ?? throw new GenerationException("PLAN_REQUIRED", "List page requires a resolved file plan.")), true);
            listContext.SetValue("module_name", list.Target.ModuleName, true);
            listContext.SetValue("ids_export", list.Target.IdsExport, true);
            listContext.SetValue("grid_key", list.Target.GridKey, true);
            listContext.SetValue("detail_key", list.Target.DetailKey, true);
            // Preserve the reviewed formatting for identifier titles; safely serialize other saved titles.
            var title = System.Text.RegularExpressions.Regex.IsMatch(list.Target.Title, "^[A-Za-z_][A-Za-z0-9_]*$")
                ? "'" + list.Target.Title + "'" : TypeScriptLiteralSerializer.Quote(list.Target.Title);
            listContext.SetValue("config_literal", "{{ mode: 'server-pagination', title: " + title + ", pageSize: 25, showToolbar: false }}", true);
            return CreateContext(listContext);
        }
        if (input is TypeScriptModelGenerationModel typedModel)
        {
            var modelContext = new ScriptObject();
            modelContext.SetValue("module_name", typedModel.Target.ModuleName, true);
            modelContext.SetValue("form_fields", ModelFields(typedModel.FormFields), true);
            modelContext.SetValue("entity_fields", ModelFields(typedModel.EntityFields), true);
            modelContext.SetValue("has_row_version", typedModel.Target.HasRowVersion, true);
            modelContext.SetValue("create_request_type", typedModel.Standard ? $"Partial<{typedModel.Target.ModuleName}FormValues>" : $"{typedModel.Target.ModuleName}FormValues", true);
            modelContext.SetValue("defaults", string.Join(", ", typedModel.FormFields.Where(f => f.DefaultLiteral is not null).Select(f => f.Name + ": " + f.DefaultLiteral)), true);
            return CreateContext(modelContext);
        }
        if (input is FormTsxTemplateModel form)
        {
            var formModel = new ScriptObject();
            formModel.SetValue("imports", form.Imports, true);
            formModel.SetValue("schema_import", form.SchemaImport, true);
            formModel.SetValue("schema_export", form.SchemaExport, true);
            formModel.SetValue("schema_binding", "{" + form.SchemaExport + "}", true);
            formModel.SetValue("scope_controls", "{{ fieldChrome: 'profile', reserveMessageSpace: false }}", true);
            formModel.SetValue("component_name", form.ComponentName, true);
            formModel.SetValue("component_parameters", form.ComponentParameters, true);
            formModel.SetValue("styles", form.Styles, true);
            formModel.SetValue("layout_open", form.LayoutOpen, true);
            formModel.SetValue("layout_close", form.LayoutClose, true);
            var sections = new ScriptArray();
            foreach (var section in form.Sections)
            {
                var item = new ScriptObject();
                item.SetValue("wrapper_open", section.WrapperOpen, true);
                item.SetValue("wrapper_close", section.WrapperClose, true);
                item.SetValue("section_props", section.SectionProps, true);
                var controls = new ScriptArray();
                foreach (var control in section.Controls) controls.Add(control);
                item.SetValue("controls", controls, true);
                sections.Add(item);
            }
            formModel.SetValue("sections", sections, true);
            return CreateContext(formModel);
        }
        if (input is FormArrayTemplateModel array)
        {
            var arrayModel = new ScriptObject();
            var items = new ScriptArray();
            foreach (var field in array.Fields) items.Add(field);
            arrayModel.SetValue("fields", items, true);
            return CreateContext(arrayModel);
        }
        if (input is not FormSchemaTemplateModel value)
            throw new GenerationException("TEMPLATE_MODEL", "No approved context mapping for this artifact model.");
        var model = new ScriptObject();
        model.SetValue("imports", value.Imports, true);
        model.SetValue("schema_export", value.SchemaExport, true);
        model.SetValue("model_type", value.ModelType, true);
        model.SetValue("fields_export", value.FieldsExport, true);
        var fields = new ScriptArray();
        foreach (var field in value.Fields) fields.Add(field);
        model.SetValue("fields", fields, true);
        model.SetValue("has_rules", value.HasRules, true);
        model.SetValue("rules", value.Rules, true);
        model.SetValue("has_adapters", value.HasAdapters, true);
        model.SetValue("adapters_export", value.AdaptersExport, true);
        model.SetValue("adapters", value.Adapters, true);
        return CreateContext(model);
    }

    private static ScriptArray ModelFields(IEnumerable<TypeScriptModelField> fields)
    {
        var items = new ScriptArray();
        foreach (var field in fields)
        {
            var item = new ScriptObject();
            item.SetValue("name", field.Name, true);
            item.SetValue("type", field.Type, true);
            items.Add(item);
        }
        return items;
    }

    private static TemplateContext CreateContext(ScriptObject model)
    {
        var globals = new ScriptObject();
        globals.SetValue("model", model, true);
        var context = new TemplateContext
        {
            StrictVariables = true,
            EnableRelaxedMemberAccess = false,
            EnableRelaxedIndexerAccess = false,
            EnableRelaxedFunctionAccess = false,
            LoopLimit = 2000,
            RecursiveLimit = 30,
            LimitToString = 2_000_000,
            NewLine = "\n",
            AutoIndent = false
        };
        context.PushCulture(CultureInfo.InvariantCulture);
        context.PushGlobal(globals);
        return context;
    }
}
