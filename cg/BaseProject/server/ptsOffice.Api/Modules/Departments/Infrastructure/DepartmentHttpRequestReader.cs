using System.Text.Json;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Modules.Departments;

/// <summary>
/// Narrow, bounded compatibility adapter for the established Department JSON
/// wire contract. Only the HTTP boundary sees JsonElement. It records (rather
/// than throws) errors that legacy PATCH used to evaluate under the SQL lock,
/// after the record and row-version checks.
/// </summary>
internal static class DepartmentHttpRequestReader
{
    private static readonly HashSet<string> Allowed = new(StringComparer.Ordinal)
    {
        "code", "name", "isActive", "cityName", "category", "rowVersion"
    };

    internal static CreateDepartmentCommand Create(JsonElement input)
    {
        var structure = CheckStructure(input);
        var errors = new Dictionary<string, string>(StringComparer.Ordinal);
        var request = new CreateDepartmentRequest();
        if (input.ValueKind == JsonValueKind.Object)
        {
            var code = ReadText(input, "code", false, errors);
            var name = ReadText(input, "name", false, errors);
            var active = ReadBool(input, "isActive", errors);
            var city = ReadText(input, "cityName", true, errors);
            var category = ReadText(input, "category", true, errors);
            request = new CreateDepartmentRequest
            {
                Code = code.Value,
                Name = name.Value,
                IsActive = active.IsSpecified && !errors.ContainsKey("isActive") ? active.Value == true : true,
                CityName = city.Value,
                Category = category.Value
            };
        }
        return new CreateDepartmentCommand(request, structure, errors);
    }

    internal static PatchDepartmentCommand Patch(JsonElement input)
    {
        var structure = CheckStructure(input);
        var errors = new Dictionary<string, string>(StringComparer.Ordinal);
        if (input.ValueKind != JsonValueKind.Object)
            return new PatchDepartmentCommand(false, null,
                default, default, default, default, default, structure, errors);

        var version = input.TryGetProperty("rowVersion", out var token) &&
            token.ValueKind == JsonValueKind.String ? token.GetString() : null;
        return new PatchDepartmentCommand(true, version,
            ReadText(input, "code", false, errors),
            ReadText(input, "name", false, errors),
            ReadBool(input, "isActive", errors),
            ReadText(input, "cityName", true, errors),
            ReadText(input, "category", true, errors),
            structure, errors);
    }

    private static DepartmentInputIssue? CheckStructure(JsonElement input)
    {
        if (input.ValueKind != JsonValueKind.Object)
            return new DepartmentInputIssue(ApplicationFailureKind.BadRequest, "Expected a department object.");

        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in input.EnumerateObject())
        {
            if (!seen.Add(property.Name) || !Allowed.Contains(property.Name))
                return new DepartmentInputIssue(ApplicationFailureKind.Validation,
                    "Unexpected or duplicate field.", property.Name);
        }
        return null;
    }

    private static FieldChange<string?> ReadText(JsonElement input, string field,
        bool allowNull, Dictionary<string, string> errors)
    {
        if (!input.TryGetProperty(field, out var value)) return default;
        if (value.ValueKind == JsonValueKind.String)
            return FieldChange<string?>.Set(value.GetString()?.Trim());
        if (allowNull && value.ValueKind == JsonValueKind.Null)
            return FieldChange<string?>.Set(null);
        errors[field] = "Enter text.";
        return FieldChange<string?>.Set(null);
    }

    private static FieldChange<bool> ReadBool(JsonElement input, string field,
        Dictionary<string, string> errors)
    {
        if (!input.TryGetProperty(field, out var value)) return default;
        if (value.ValueKind is JsonValueKind.True or JsonValueKind.False)
            return FieldChange<bool>.Set(value.GetBoolean());
        errors[field] = "Choose true or false.";
        return FieldChange<bool>.Set(false);
    }
}
