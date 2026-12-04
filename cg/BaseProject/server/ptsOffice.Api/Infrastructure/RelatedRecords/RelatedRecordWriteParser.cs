using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.RelatedRecords;

// Pure, spec-allowlisted request parser used by both Phone and Address records.
internal static class RelatedRecordWriteParser
{
    internal static Dictionary<string, object?> ReadValues(RelatedRecordDefinition spec, JsonElement body, bool patch)
    {
        if (body.ValueKind != JsonValueKind.Object)
            throw InvalidField("body", "Expected object");
        var values = new Dictionary<string, object?>(StringComparer.Ordinal);
        var errors = new Dictionary<string, string>(StringComparer.Ordinal);
        foreach (var property in body.EnumerateObject())
        {
            var field = spec.Fields.FirstOrDefault(field => field.Name == property.Name);
            if (field is null || values.ContainsKey(property.Name))
            {
                errors[property.Name] = "Unknown, duplicate or read-only field";
                continue;
            }

            var value = property.Value;
            switch (field.Kind)
            {
                case JsonValueKind.String when value.ValueKind == JsonValueKind.String:
                    var text = value.GetString()!;
                    if (text.Length <= field.MaxLength && (field.AllowEmpty || !string.IsNullOrWhiteSpace(text)) && (field.Choices is null || field.Choices.Contains(text)))
                        values.Add(field.Name, text);
                    break;
                case JsonValueKind.True when value.ValueKind is JsonValueKind.True or JsonValueKind.False:
                    values.Add(field.Name, value.GetBoolean());
                    break;
                case JsonValueKind.Number when value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number) && number > 0:
                    values.Add(field.Name, number);
                    break;
            }

            if (!values.ContainsKey(property.Name))
                errors[property.Name] = "Invalid field value";
        }

        if (!patch)
            foreach (var field in spec.Fields)
                if (!values.ContainsKey(field.Name))
                    errors.TryAdd(field.Name, "Required");
        if (errors.Count > 0)
            throw new ApiProblem(422, $"Invalid {spec.Table} record", errors);
        return values;
    }

    private static ApiProblem InvalidField(string field, string message) => ApiProblemFactory.Field(field, message);
}
