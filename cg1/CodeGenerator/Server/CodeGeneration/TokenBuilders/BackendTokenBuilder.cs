using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;

namespace CodeGenerator.Api.CodeGeneration.TokenBuilders;

public static class BackendTokenBuilder
{
    public static void Build(GenerationMetadata model, IDictionary<string, string> tokens)
    {
        tokens.Add("primary_key_property", model.Fields.Single(f => f.ColumnId == model.PrimaryKeyColumnId).PropertyName);
        var properties = new StringBuilder();
        var requests = new StringBuilder();
        foreach (var field in model.Fields)
        {
            if (field.StringArray is { } array)
            {
                properties.AppendLine("    [JsonIgnore]");
                properties.Append("    public string ").Append(field.PropertyName).AppendLine(" { get; init; } = \"[]\";");
                properties.Append("    [JsonPropertyName(").Append(JsonSerializer.Serialize(field.WireName)).AppendLine(")]");
                properties.Append("    public string[] ").Append(array.LogicalPropertyName).Append(" => System.Text.Json.JsonSerializer.Deserialize<string[]>(").Append(field.PropertyName).AppendLine(") ?? [];");
            }
            else
            {
            properties.Append("    [JsonPropertyName(").Append(JsonSerializer.Serialize(field.WireName)).AppendLine(")]");
            if (field.ExactNumber is not null) properties.AppendLine("    [JsonNumberHandling(JsonNumberHandling.WriteAsString)]");
            properties.Append("    public ").Append(field.CSharpType).Append(' ').Append(field.PropertyName).Append(" { get; init; }");
            if (field.CSharpType == "string") properties.Append(" = string.Empty;");
            if (field.CSharpType == "byte[]") properties.Append(" = [];");
            properties.AppendLine();
            }
            if (!field.FormCandidate) continue;
            requests.Append("    [JsonPropertyName(").Append(JsonSerializer.Serialize(field.WireName)).AppendLine(")]");
            if (field.StringArray is not null)
            {
                requests.Append("    public string[]? ").Append(field.RequestPropertyName).AppendLine(" { get; init; } = [];");
                continue;
            }
            if (field.UiRequired == true) requests.AppendLine("    [Required]");
            else if (field.SqlIsNullable == false) requests.AppendLine("    [Required(AllowEmptyStrings = true)]");
            var control = field.FormSchema?.GetValueOrDefault("ControlType") as string;
            var kind = field.FormSchema?.GetValueOrDefault("ValueKind") as string;
            if (control == "EML" || kind == "email") requests.AppendLine("    [EmailAddress]");
            if (control == "URL" || kind == "url") requests.AppendLine("    [Url]");
            if (field.DataType == "text" && field.Length is > 0) requests.Append("    [StringLength(").Append(field.Length.Value).AppendLine(")]");
            if (field.WritePolicy?.Pattern is { } pattern) requests.Append("    [RegularExpression(").Append(JsonSerializer.Serialize(pattern)).AppendLine(")] ");
            // The HTTP reader will distinguish omitted values from explicitly supplied values.
            // No SQL/UI default is invented here.
            requests.Append("    public ").Append(field.CSharpType.TrimEnd('?')).Append("? ").Append(field.PropertyName).AppendLine(" { get; init; }");
        }
        var writeFields = model.Fields.Where(f => f.FormCandidate).ToArray();
        var shared = model.SharedWritePolicy is not null;
        if (shared) requests.AppendLine("    [JsonIgnore]\n    internal int[] SpecifiedColumnIds { get; init; } = [];");
        tokens.Add("dto_properties", properties.ToString().TrimEnd());
        tokens.Add("write_parameters", shared
            ? string.Join(", ", writeFields.Select(f => $"{f.CSharpType.TrimEnd('?')}? {f.PropertyName}").Append("int[] SpecifiedColumnIds"))
            : string.Join(", ", writeFields.Select(f => $"{f.CSharpType} {f.PropertyName}")));
        tokens.Add("request_properties", requests.ToString().TrimEnd());
        tokens.Add("patch_parameters", string.Concat(writeFields.Select(f => $"    FieldChange<{(f.RequestCSharpType.TrimEnd('?') + "?")}> {f.RequestPropertyName},\n")));
        tokens.Add("concurrency_parameter", model.Fields.Any(f => f.SqlIsRowVersion == true) ? "    string? ExpectedRowVersion,\n" : "");
    }
}
