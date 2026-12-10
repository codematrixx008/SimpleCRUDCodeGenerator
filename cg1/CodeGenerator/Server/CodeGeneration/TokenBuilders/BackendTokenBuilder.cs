using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using CodeGenerator.Api.CodeGeneration.Engine;
using CodeGenerator.Api.CodeGeneration.Formatting;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

public static class BackendTokenBuilder
{
    internal static void Build(GenerationMetadata model, IDictionary<string, string> tokens, PartialTemplateRenderer partials)
    {
        tokens.Add("primary_key_property", model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId).PropertyName);
        var properties = new IndentedCodeBuilder(4);
        var requests = new IndentedCodeBuilder(4);
        using (properties.IndentScope())
        using (requests.IndentScope())
        foreach (var field in model.Fields)
        {
            var wire = JsonSerializer.Serialize(field.WireName);
            properties.AppendBlock(partials.Render(PartialTemplateId.DtoProperty,
                ("wire_literal", wire), ("property_name", field.PropertyName), ("type_name", field.CSharpType),
                ("is_array", field.StringArray is not null), ("array_property", field.StringArray?.LogicalPropertyName ?? ""),
                ("exact_number", field.ExactNumber is not null),
                ("initializer", field.CSharpType == "string" ? " = string.Empty;" : field.CSharpType == "byte[]" ? " = [];" : "")));
            if (!field.FormCandidate) continue;
            var control = field.FormSchema?.GetValueOrDefault("ControlType") as string;
            var kind = field.FormSchema?.GetValueOrDefault("ValueKind") as string;
            requests.AppendBlock(partials.Render(PartialTemplateId.RequestProperty,
                ("wire_literal", wire), ("is_array", field.StringArray is not null), ("request_property", field.RequestPropertyName),
                ("ui_required", field.UiRequired == true), ("storage_required", field.SqlIsNullable == false),
                ("email", control == "EML" || kind == "email"), ("url", control == "URL" || kind == "url"),
                ("has_length", field.DataType == "text" && field.Length is > 0), ("length", field.Length ?? 0),
                ("has_pattern", field.WritePolicy?.Pattern is not null), ("pattern_literal", JsonSerializer.Serialize(field.WritePolicy?.Pattern)),
                ("type_name", field.CSharpType.TrimEnd('?')), ("property_name", field.PropertyName)));
        }
        var writeFields = model.Fields.Where(f => f.FormCandidate).ToArray();
        var shared = model.SharedWritePolicy is not null;
        if (shared) requests.AppendLine("    [JsonIgnore]\n    internal int[] SpecifiedColumnIds { get; init; } = [];");
        tokens.Add("dto_properties", properties.ToString().TrimEnd());
        tokens.Add("write_parameters", shared
            ? string.Join(",\n    ", writeFields.Select(f => $"{f.CSharpType.TrimEnd('?')}? {f.PropertyName}").Append("int[] SpecifiedColumnIds"))
            : string.Join(",\n    ", writeFields.Select(f => $"{f.CSharpType} {f.PropertyName}")));
        tokens.Add("request_properties", requests.ToString().TrimEnd());
        tokens.Add("patch_parameters", string.Concat(writeFields.Select(f => partials.Render(PartialTemplateId.PatchParameter,
            ("type_name", f.RequestCSharpType.TrimEnd('?')), ("request_property", f.RequestPropertyName)) + "\n")));
        tokens.Add("concurrency_parameter", model.Fields.Any(f => f.SqlIsRowVersion == true) ? "    string? ExpectedRowVersion,\n" : "");
    }
}
