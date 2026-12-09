using System.Text.Json;

namespace ptsOffice.Api.Infrastructure.Http.Validation;

/// <summary>
/// Side-effect-free first-property-wins structural inspection of a fixed JSON
/// business input. Names are compared with Ordinal casing: "name" != "Name".
/// Keep specialized dynamic/multipart endpoints out of this contract.
/// </summary>
public static class FixedJsonStructureValidator
{
    public sealed record Issue(int Status, string Message, string? Field = null);

    public static Issue? Inspect(JsonElement root, IEnumerable<string> allowedFields)
    {
        ArgumentNullException.ThrowIfNull(allowedFields);
        if (root.ValueKind != JsonValueKind.Object)
            return new Issue(400, "Expected a JSON object.");

        var allowed = new HashSet<string>(allowedFields, StringComparer.Ordinal);
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in root.EnumerateObject())
        {
            // EnumerateObject retains duplicate keys (GetProperty alone cannot).
            if (!seen.Add(property.Name) || !allowed.Contains(property.Name))
                return new Issue(422, "Unexpected or duplicate field.", property.Name);
        }
        return null;
    }
}
