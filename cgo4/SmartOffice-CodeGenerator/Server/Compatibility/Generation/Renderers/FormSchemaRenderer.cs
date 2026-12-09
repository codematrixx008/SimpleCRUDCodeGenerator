using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Templating;
using CodeGenerator.Api.Output.Diff;

namespace CodeGenerator.Api.Generation.Renderers;

public sealed class FormSchemaRenderer(ITemplateEngine engine, BaselineSourceReader baseline) : IArtifactRenderer<FormSchemaGenerationModel>
{
    public string Render(FormSchemaGenerationModel model, CancellationToken cancellationToken = default)
    {
        var target = model.Target;
        if (target.Region is { } region)
        {
            var original = baseline.Read(target.RelativePath);
            if (!original.Hash.Equals(region.SourceHash, StringComparison.OrdinalIgnoreCase) || region.Start < 0 || region.Length < 2 || region.Start > original.Content.Length - region.Length || original.Content[region.Start] != '[' || original.Content[region.Start + region.Length - 1] != ']')
                throw new GenerationException("REGION_CONFLICT", "Reviewed source region no longer matches the pinned baseline.");
            var rendered = engine.Render("react.form-schema-array", new FormArrayTemplateModel(model.Fields.OrderBy(f => f.DisplayOrder).Select(f => FormFieldSerializer.Render(f, region.Expressions)).ToArray()), cancellationToken).TrimEnd();
            return original.Content[..region.Start] + rendered + original.Content[(region.Start + region.Length)..];
        }
        var withRules = model.Fields.Where(f => f.Validations.Count > 0).ToArray();
        var withAdapters = model.Fields.Where(f => f.AdapterKey is not null).ToArray();
        var imports = new List<string>();
        if (withRules.Length > 0) imports.Add("import { rule } from 'my-bs-controls';");
        imports.Add("import { schemaToFieldDefinitions, type SchemaFormFieldInput" +
            (withAdapters.Length > 0 ? ", type BsFormFieldAdapters, bsNullableNumericOptionAdapter" : "") + " } from 'my-bs-controls/forms';");
        imports.Add($"import type {{ {target.ModelType} }} from {TypeScriptLiteralSerializer.Quote(target.ModelImport ?? throw new GenerationException("TARGET_IMPORT", "Missing model import."))};");
        string RenderRule(ValidationRuleGenerationModel rule) => "rule(" + TypeScriptLiteralSerializer.Quote(rule.Rule) + ", " + TypeScriptLiteralSerializer.Render(rule.Arguments) +
            (rule.Message is null ? "" : ", " + TypeScriptLiteralSerializer.Quote(rule.Message)) + ")";
        var rules = "{\n" + string.Join("\n", withRules.Select(f => "    " + TypeScriptLiteralSerializer.Identifier(f.FieldName) + ": [" + string.Join(", ", f.Validations.Select(RenderRule)) + "],")) + "\n  }";
        var adapters = "{\n" + string.Join("\n", withAdapters.Select(f => "  " + TypeScriptLiteralSerializer.Identifier(f.FieldName) + ": bsNullableNumericOptionAdapter,")) + "\n}";
        var context = new FormSchemaTemplateModel(model.PlannedImports is { } planned ? TypeScriptImportResolver.Render(planned) : string.Join("\n", imports), target.SchemaExport, target.ModelType, target.FieldsExport ?? throw new GenerationException("TARGET_EXPORT", "Missing fields export."),
            model.Fields.OrderBy(f => f.DisplayOrder).Select(FormFieldSerializer.Render).ToArray(), withRules.Length > 0, rules, withAdapters.Length > 0,
            target.AdaptersExport ?? "", adapters);
        return engine.Render("react.form-schema", context, cancellationToken);
    }
}
