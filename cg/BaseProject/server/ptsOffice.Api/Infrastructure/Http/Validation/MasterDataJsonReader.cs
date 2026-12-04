using System.Text.Json;
using ptsOffice.Api.Shared.Application;

namespace ptsOffice.Api.Infrastructure.Http.Validation;

/// <summary>
/// Narrow wire adapter for existing fixed master-data endpoints. This reader
/// does not enforce business rules or perform SQL work. Unlike default MVC model
/// binding, it retains case-sensitive, unknown and duplicate property checks.
/// Errors are deferred so PATCH can preserve missing-record/version precedence.
/// </summary>
internal sealed class MasterDataJsonReader
{
    private readonly JsonElement _input;
    private readonly MasterDataInputIssue? _structure;
    private readonly Dictionary<string, string> _errors = new(StringComparer.Ordinal);

    internal MasterDataJsonReader(JsonElement input, string noun, params string[] allowed)
    {
        _input = input;
        if (input.ValueKind != JsonValueKind.Object)
        {
            _structure = new MasterDataInputIssue(ApplicationFailureKind.BadRequest, $"Expected a {noun} object.");
            return;
        }
        var seen = new HashSet<string>(StringComparer.Ordinal);
        foreach (var property in input.EnumerateObject())
        {
            if (!seen.Add(property.Name) || !allowed.Contains(property.Name, StringComparer.Ordinal))
            {
                _structure = new MasterDataInputIssue(ApplicationFailureKind.Validation,
                    "Unexpected or duplicate field.", property.Name);
                break;
            }
        }
    }

    internal MasterDataInputState State => new(_input.ValueKind == JsonValueKind.Object,
        _structure, new Dictionary<string, string>(_errors, StringComparer.Ordinal));

    internal FieldChange<string?> Text(string field, bool allowNull = false)
    {
        if (!TryGet(field, out var value)) return default;
        if (value.ValueKind == JsonValueKind.String)
            return FieldChange<string?>.Set(value.GetString()?.Trim());
        if (allowNull && value.ValueKind == JsonValueKind.Null)
            return FieldChange<string?>.Set(null);
        _errors[field] = "Enter text.";
        return FieldChange<string?>.Set(null);
    }

    internal FieldChange<bool> Active(string field = "isActive")
    {
        if (!TryGet(field, out var value)) return default;
        if (value.ValueKind is JsonValueKind.True or JsonValueKind.False)
            return FieldChange<bool>.Set(value.GetBoolean());
        _errors[field] = "Choose true or false.";
        return FieldChange<bool>.Set(false);
    }

    internal FieldChange<int> ParentId(string field)
    {
        if (!TryGet(field, out var value)) return default;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var id) && id > 0)
            return FieldChange<int>.Set(id);
        _errors[field] = "Choose a valid parent.";
        return FieldChange<int>.Set(0);
    }

    internal FieldChange<int> RequiredParentId(string field)
    {
        var value = ParentId(field);
        if (!value.IsSpecified && _input.ValueKind == JsonValueKind.Object)
            _errors[field] = "Choose a valid parent.";
        return value;
    }

    internal FieldChange<string[]?> Areas()
    {
        const string field = "applicationAreas";
        if (!TryGet(field, out var value)) return default;
        if (value.ValueKind != JsonValueKind.Array || value.GetArrayLength() > 5)
        {
            _errors[field] = "Choose valid application areas.";
            return FieldChange<string[]?>.Set(null);
        }
        var areas = value.EnumerateArray().Select(item =>
            item.ValueKind == JsonValueKind.String ? item.GetString()! : "").ToArray();
        if (areas.Any(item => item is not ("web" or "desktop" or "mobile" or "data" or "operations"))
            || areas.Distinct().Count() != areas.Length)
            _errors[field] = "Choose distinct valid application areas.";
        return FieldChange<string[]?>.Set(areas);
    }

    internal string? RowVersion()
    {
        return TryGet("rowVersion", out var value) && value.ValueKind == JsonValueKind.String
            ? value.GetString() : null;
    }

    private bool TryGet(string field, out JsonElement value)
    {
        if (_input.ValueKind == JsonValueKind.Object)
            return _input.TryGetProperty(field, out value);
        value = default;
        return false;
    }
}
