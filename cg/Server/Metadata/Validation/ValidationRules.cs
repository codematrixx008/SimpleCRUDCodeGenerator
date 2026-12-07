using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Services;

public static class ValidationRules
{
    public static ValidationCatalog Catalog { get; } = LoadCatalog();

    private static ValidationCatalog LoadCatalog()
    {
        using var stream = typeof(ValidationRules).Assembly.GetManifestResourceStream(
            "CodeGenerator.Api.Catalogs.validations.json")
            ?? throw new InvalidOperationException("Validation catalog is missing.");
        return JsonSerializer.Deserialize<ValidationCatalog>(stream, new JsonSerializerOptions(JsonSerializerDefaults.Web))
            ?? throw new InvalidOperationException("Validation catalog is invalid.");
    }

    private static MetadataValidationException Invalid(string message) => new(message);

    private static JsonObject ReadObject(string? raw)
    {
        if (raw is null) return new JsonObject();
        if (raw.Length > 262144) throw Invalid("Validation settings are too large.");
        try
        {
            return JsonNode.Parse(raw) as JsonObject ?? throw Invalid("Validation settings must be an object.");
        }
        catch (JsonException)
        {
            throw Invalid("Validation settings contain invalid JSON.");
        }
    }

    private static string? StringValue(JsonNode? node) =>
        node is JsonValue value && value.TryGetValue<string>(out var text) ? text : null;

    private static decimal? NumberValue(JsonNode? node) =>
        node is JsonValue value && value.TryGetValue<decimal>(out var number) ? number : null;

    private static bool? BooleanValue(JsonNode? node) =>
        node is JsonValue value && value.TryGetValue<bool>(out var flag) ? flag : null;

    private static int? IdValue(JsonNode? node)
    {
        var number = NumberValue(node);
        if (number is > 0 and <= int.MaxValue && decimal.Truncate(number.Value) == number.Value)
            return (int)number.Value;
        return int.TryParse(StringValue(node), NumberStyles.None, CultureInfo.InvariantCulture, out var id) && id > 0
            ? id : null;
    }

    public static string ValueType(AppColumn column)
    {
        if (column.ControlType == "MCB") return "collection";
        if (column.ValueKind == "bigint") return "string"; // Preserve exact integer strings.
        if (column.ValueKind is "integer" or "decimal" or "float" or "percent" or "currency" ||
            column.DataType is "integer" or "decimal" or "float") return "number";
        if (column.ValueKind is "day" or "date" or "instant" or "localDateTime" ||
            column.DataType is "date" or "datetime") return "date";
        if (column.ValueKind == "boolean" || column.DataType == "boolean") return "boolean";
        return "string";
    }

    private static bool Compatible(ValidatorDefinition definition, AppColumn column) =>
        definition.ValueTypes.Contains("any") || definition.ValueTypes.Contains(ValueType(column));

    // Other AppColumnProperties settings are outside this phase. Reject attempts to change them.
    public static void CheckUnrelatedSettings(string? original, string? proposed)
    {
        if (original == proposed) return;
        var before = ReadObject(original);
        var after = ReadObject(proposed);
        before.Remove("Rules");
        after.Remove("Rules");
        before.Remove("WritePolicy");
        after.Remove("WritePolicy");
        before.Remove("AuditRole");
        after.Remove("AuditRole");
        if (!JsonNode.DeepEquals(before, after))
            throw Invalid("Only reviewed validation, write-policy and audit-role settings can be changed.");
    }

    public static void Validate(AppColumn column, IReadOnlyDictionary<int, AppColumn> columns)
    {
        var settings = ReadObject(column.ValidationSettingsJson);
        if (!settings.TryGetPropertyValue("Rules", out var node)) return;
        if (node is not JsonArray rules || rules.Count > Catalog.Validators.Length)
            throw Invalid("Invalid validation rule list.");

        var seen = new HashSet<string>(StringComparer.Ordinal);
        var active = new Dictionary<string, JsonObject>(StringComparer.Ordinal);
        foreach (var item in rules)
        {
            if (item is not JsonObject rule || StringValue(rule["ValidationId"]) is not { } id ||
                BooleanValue(rule["Enabled"]) is not { } enabled || rule["Parameters"] is not JsonObject parameters ||
                !seen.Add(id)) throw Invalid("Invalid or duplicate validation rule.");
            var definition = Catalog.Validators.FirstOrDefault(value => value.ValidationId == id)
                ?? throw Invalid("Unknown validator.");
            if (StringValue(rule["MessageKey"]) != definition.MessageKey)
                throw Invalid("Invalid validator message configuration.");
            if (id == "required" || (id == "maxLength" && column.DataType == "text" && ValueType(column) == "string"))
                throw Invalid("Required and text Maximum Length must be stored in the column metadata.");
            if (enabled && !Compatible(definition, column))
                throw Invalid($"{definition.Label} is not applicable to the selected data type.");
            if (parameters.Any(pair => !definition.Parameters.Any(parameter => parameter.Name == pair.Key)))
                throw Invalid($"{definition.Label} has an unsupported parameter.");
            foreach (var parameter in definition.Parameters)
            {
                var value = parameters[parameter.Name];
                if (value is null)
                {
                    if (enabled && parameter.Required) throw Invalid($"{definition.Label} requires {ParameterLabel(parameter.Name)}.");
                    continue;
                }
                if (parameter.Type == "number" && NumberValue(value) is null ||
                    parameter.Type == "string" && (StringValue(value) is not { } text || text.Length > 4000 || (enabled && parameter.Required && string.IsNullOrWhiteSpace(text))) ||
                    parameter.Type == "columnId" && IdValue(value) is null)
                    throw Invalid($"{definition.Label} has an invalid {ParameterLabel(parameter.Name)}.");
            }
            if (!enabled) continue;
            ValidateParameters(definition, parameters, column, columns);
            active.Add(id, parameters);
        }
        if (active.ContainsKey("uppercase") && active.ContainsKey("lowercase"))
            throw Invalid("Uppercase and Lowercase cannot both be enabled.");
        if (active.ContainsKey("positive") && active.ContainsKey("max") && NumberValue(active["max"]["max"]) <= 0)
            throw Invalid("Positive conflicts with Maximum.");
        var min = active.TryGetValue("minLength", out var minimum) ? NumberValue(minimum["min"]) : null;
        var max = column.DataType == "text" && ValueType(column) == "string" ? column.Length :
            active.TryGetValue("maxLength", out var maximum) ? NumberValue(maximum["max"]) : null;
        var exact = active.TryGetValue("exactLength", out var exactRule) ? NumberValue(exactRule["length"]) : null;
        if (min > max || exact < min || exact > max)
            throw Invalid("Length rules conflict with each other.");
        if (active.TryGetValue("min", out var minRule) && active.TryGetValue("max", out var maxRule) &&
            NumberValue(minRule["min"]) > NumberValue(maxRule["max"]))
            throw Invalid("Minimum cannot exceed Maximum.");
        if (active.TryGetValue("minAge", out var minAge) && active.TryGetValue("maxAge", out var maxAge) &&
            NumberValue(minAge["minAge"]) > NumberValue(maxAge["maxAge"]))
            throw Invalid("Minimum age cannot exceed Maximum age.");
        if (active.TryGetValue("minItems", out var minItems) && active.TryGetValue("maxItems", out var maxItems) &&
            NumberValue(minItems["min"]) > NumberValue(maxItems["max"]))
            throw Invalid("Minimum items cannot exceed Maximum items.");
    }

    private static string ParameterLabel(string name) => name switch
    {
        "otherColumnId" or "targetColumnId" => "a column",
        "targetTableId" => "a table",
        _ => name
    };

    private static void ValidateParameters(ValidatorDefinition definition, JsonObject p, AppColumn column,
        IReadOnlyDictionary<int, AppColumn> columns)
    {
        var id = definition.ValidationId;
        if (id is "minLength" or "maxLength" or "exactLength" or "decimalPlaces" or "minAge" or "maxAge" or "ageRange" or "minItems" or "maxItems")
        {
            foreach (var parameter in definition.Parameters.Where(parameter => parameter.Type == "number"))
            {
                var number = NumberValue(p[parameter.Name]);
                if (number is null || number < 0 || number > int.MaxValue || decimal.Truncate(number.Value) != number.Value)
                    throw Invalid($"{definition.Label} requires a non-negative whole number.");
            }
        }
        if (id == "multipleOf" && NumberValue(p["multiple"]) <= 0)
            throw Invalid("Multiple must be greater than zero.");
        if (id == "range" && NumberValue(p["min"]) > NumberValue(p["max"]) ||
            id == "ageRange" && NumberValue(p["minAge"]) > NumberValue(p["maxAge"]))
            throw Invalid($"{definition.Label} has an invalid range.");
        if (id is "dateBefore" or "dateAfter" or "dateRange")
        {
            DateOnly ParseDate(string name) => DateOnly.TryParseExact(StringValue(p[name]), "yyyy-MM-dd", CultureInfo.InvariantCulture,
                DateTimeStyles.None, out var date) ? date : throw Invalid($"{definition.Label} requires a valid date.");
            if (id == "dateRange")
            {
                if (ParseDate("minDate") > ParseDate("maxDate")) throw Invalid("Date range is reversed.");
            }
            else _ = ParseDate("date");
        }
        if (p.ContainsKey("otherColumnId"))
        {
            if (IdValue(p["otherColumnId"]) is not int otherId || otherId == column.ColumnId ||
                !columns.TryGetValue(otherId, out var other) || other.TableId != column.TableId || ValueType(other) != ValueType(column))
                throw Invalid("Select another compatible column in the same table.");
        }
        if (id is "exists" or "notExists" or "foreignKeyExists")
        {
            var tableId = IdValue(p["targetTableId"]);
            var columnId = IdValue(p["targetColumnId"]);
            if (tableId is null && columnId is null && id != "foreignKeyExists") return;
            if (tableId is null || columnId is null || !columns.TryGetValue(columnId.Value, out var target) || target.TableId != tableId)
                throw Invalid("Select a valid target table and column.");
        }
    }
}
