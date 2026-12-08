using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Infrastructure.Parsing;

/// <summary>
/// Reusable JSON write primitives shared by the master-data parsers.
/// This class intentionally does not own module business rules, default values,
/// row-version checks, persistence, or SQL field allowlists.
/// </summary>
internal static class JsonWriteParsing
{
    internal static void RequireAllowedObject(
        JsonElement input,
        string expectedObjectMessage,
        params string[] allowedProperties)
    {
        if (input.ValueKind != JsonValueKind.Object)
            throw new ApiProblem(400, expectedObjectMessage);

        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in input.EnumerateObject())
        {
            if (!seen.Add(property.Name) || !allowedProperties.Contains(property.Name, StringComparer.Ordinal))
                throw ApiProblemFactory.Field(property.Name, "Unexpected or duplicate field.");
        }
    }

    internal static string? ReadText(
        JsonElement input,
        string field,
        string? fallback,
        bool allowNull = false)
    {
        if (!input.TryGetProperty(field, out var value))
            return fallback;
        if (allowNull && value.ValueKind == JsonValueKind.Null)
            return null;
        if (value.ValueKind != JsonValueKind.String)
            throw ApiProblemFactory.Field(field, "Enter text.");
        return value.GetString()?.Trim();
    }

    internal static bool ReadActive(JsonElement input, string field, bool? fallback)
    {
        if (!input.TryGetProperty(field, out var value))
            return fallback ?? true;
        if (value.ValueKind is not (JsonValueKind.True or JsonValueKind.False))
            throw ApiProblemFactory.Field(field, "Choose true or false.");
        return value.GetBoolean();
    }

    internal static int ReadPositiveParentId(JsonElement input, string field, int? fallback)
    {
        if (!input.TryGetProperty(field, out var value) && fallback.HasValue)
            return fallback.Value;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var id) && id > 0)
            return id;
        throw ApiProblemFactory.Field(field, "Choose a valid parent.");
    }
}
