using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Resolvers;
using CodeGenerator.Api.Generation.Serializers;

namespace CodeGenerator.Api.Generation.Validators;

public sealed class FormSchemaValidator
{
    public void ValidateTarget(TargetModuleContract target)
    {
        foreach (var name in new[] { target.ModelType, target.SchemaExport, target.FieldsExport, target.AdaptersExport }.OfType<string>())
            TypeScriptLiteralSerializer.Identifier(name);
        if (!target.RelativePath.StartsWith("client/src/modules/", StringComparison.Ordinal) || !target.RelativePath.EndsWith(".schema.ts", StringComparison.Ordinal) || target.RelativePath.Split('/').Any(s => s is ".." or "." or "") || target.RelativePath.Contains('\\') || (target.Region is null && (target.ModelImport is null || !target.ModelImport.StartsWith("../", StringComparison.Ordinal))))
            throw new GenerationException("OUTPUT_PATH", "Invalid target source path.");
    }

    public void Validate(FormSchemaGenerationModel model)
    {
        if (model.Fields.Count is 0 or > 1000) throw new GenerationException("FIELD_COUNT", "Expected 1–1000 form fields.");
        var names = new HashSet<string>(StringComparer.Ordinal);
        var dependencyGraph = new Dictionary<string, string[]>(StringComparer.Ordinal);
        foreach (var field in model.Fields)
        {
            if (!model.Target.ModelFields.Contains(field.FieldName) || !names.Add(field.FieldName)) throw new GenerationException("MODEL_FIELD", $"Unknown or duplicate model field: {field.FieldName}.");
            foreach (var rule in field.Validations.Where(r => r.Rule == "equalToField"))
                if (rule.Arguments.Properties.SingleOrDefault(p => p.Name == "field")?.Value is not TsString other || other.Value == field.FieldName || !model.Fields.Any(f => f.FieldName == other.Value))
                    throw new GenerationException("DEPENDENCY", $"Validation target missing from form for {field.FieldName}.");
            if (field.Properties.SingleOrDefault(p => p.Name == "OptionDependsOn")?.Value is TsObject dependencies)
            {
                foreach (var dependency in dependencies.Properties)
                    if (dependency.Value is not TsString binding || binding.Value == field.FieldName || !model.Fields.Any(f => f.FieldName == binding.Value))
                        throw new GenerationException("DEPENDENCY", $"Missing or self-referencing dependency for {field.FieldName}.");
                dependencyGraph[field.FieldName] = dependencies.Properties.Select(p => ((TsString)p.Value).Value).ToArray();
            }
        }
        if (model.Target.Region is { } region)
        {
            // Authored companions may reference any original field; do not invalidate them.
            if (!names.SetEquals(model.Target.ModelFields)) throw new GenerationException("REGION_MEMBERSHIP", "Mixed/authored file requires its reviewed field membership; changing it requires companion review.");
            if (!model.Fields.Where(f => f.AdapterKey is not null).Select(f => f.FieldName).ToHashSet(StringComparer.Ordinal).SetEquals(region.AdapterFields))
                throw new GenerationException("REGION_ADAPTERS", "Authored adapter bindings would change.");
            if (model.Fields.Any(f => f.Validations.Count != 0)) throw new GenerationException("REGION_VALIDATION", "New rules require reviewing the existing authored validation companion.");
            string Canonical(TsValue value) => value switch
            {
                TsObject o => TypeScriptLiteralSerializer.Render(new TsObject(o.Properties.OrderBy(p => p.Name, StringComparer.Ordinal).Select(p => new TsProperty(p.Name, Normalize(p.Value))).ToArray())),
                _ => TypeScriptLiteralSerializer.Render(Normalize(value))
            };
            TsValue Normalize(TsValue value) => value switch
            {
                TsObject o => new TsObject(o.Properties.OrderBy(p => p.Name, StringComparer.Ordinal).Select(p => new TsProperty(p.Name, Normalize(p.Value))).ToArray()),
                TsArray a => new TsArray(a.Values.Select(Normalize).ToArray()),
                _ => value
            };
            string[] keys = ["ControlType", "ComponentType", "SourceKey", "ActionKey", "ChoiceGroupId", "ChoiceValueMode", "Options", "OptionDependsOn", "IsReadOnly", "IsDisabled", "PhysicalColumnName", "ResetOnFilterChange", "RetainCurrentOption", "OptionColumns", "OptionLoadingMode", "OptionSearchMode"];
            foreach (var guard in region.Guards)
            {
                var field = model.Fields.Single(f => f.FieldName == guard.FieldName);
                if (field.ColumnId != guard.ColumnId) throw new GenerationException("REGION_IDENTITY", "Authored field identity changed.");
                var actual = new TsObject(field.Properties.Where(p => guard.Exact || keys.Contains(p.Name)).ToArray());
                if (Canonical(actual) != Canonical(FormFieldResolver.Value(guard.Properties)))
                    throw new GenerationException("REGION_DEPENDENCY", $"Companion-sensitive configuration changed for {field.FieldName}; review the target contract.");
            }
        }
        var visiting = new HashSet<string>(StringComparer.Ordinal);
        var visited = new HashSet<string>(StringComparer.Ordinal);
        void Visit(string field)
        {
            if (visited.Contains(field)) return;
            if (!visiting.Add(field)) throw new GenerationException("DEPENDENCY_CYCLE", $"Cyclic option dependency at {field}.");
            if (dependencyGraph.TryGetValue(field, out var edges)) foreach (var edge in edges) Visit(edge);
            visiting.Remove(field); visited.Add(field);
        }
        foreach (var name in dependencyGraph.Keys) Visit(name);
    }
}
