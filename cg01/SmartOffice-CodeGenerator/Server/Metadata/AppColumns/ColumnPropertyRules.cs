using System.Text.Json;
using System.Numerics;
using System.Globalization;
using System.Text.RegularExpressions;
using CodeGenerator.Api.Models;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Services;

public static class ColumnPropertyRules
{
    private static void Text(string? value, int limit)
    {
        if (value?.Length > limit) throw new MetadataValidationException("Column property exceeds its maximum length.");
    }

    private static void DecimalText(string? value)
    {
        // SQL decimal(38,10) cannot be safely represented by a JavaScript number or CLR decimal.
        if (value is not null && !Regex.IsMatch(value, @"^-?[0-9]{1,28}(\.[0-9]{1,10})?$"))
            throw new MetadataValidationException("Numeric limits must have at most 28 integer and 10 fractional digits.");
    }

    private static BigInteger ScaledNumber(string value)
    {
        var parts = value.TrimStart('-').Split('.');
        var number = BigInteger.Parse(parts[0] + (parts.Length == 2 ? parts[1] : "").PadRight(10, '0'), CultureInfo.InvariantCulture);
        return value.StartsWith('-') ? -number : number;
    }

    private static void JsonShape(string? raw, JsonValueKind kind)
    {
        if (raw is null) return;
        if (raw.Length > 262144) throw new MetadataValidationException("Column settings are too large.");
        try
        {
            using var json = JsonDocument.Parse(raw);
            if (json.RootElement.ValueKind != kind) throw new MetadataValidationException("Invalid column settings shape.");
        }
        catch (JsonException)
        {
            throw new MetadataValidationException("Invalid column settings JSON.");
        }
    }

    public static void Validate(AppColumn column, AppColumn? original)
    {
        Text(column.ValueAdapterKey, 60);
        Text(column.Placeholder, 200);
        Text(column.PlaceholderKey, 128);
        Text(column.HelpText, 500);
        Text(column.HelpTextKey, 128);
        DecimalText(column.Min);
        DecimalText(column.Max);
        DecimalText(column.Step);
        if (column.Min is not null && column.Max is not null && ScaledNumber(column.Min) > ScaledNumber(column.Max))
            throw new MetadataValidationException("Minimum value cannot exceed maximum value.");
        if (column.Step is not null && ScaledNumber(column.Step) <= BigInteger.Zero)
            throw new MetadataValidationException("Step must be greater than zero.");
        if (column.OptionLoadingMode is not (null or "eager" or "lazy") ||
            column.OptionSearchMode is not (null or "local" or "server"))
            throw new MetadataValidationException("Invalid option loading or search mode.");
        JsonShape(column.OptionColumnsJson, JsonValueKind.Array);
        JsonShape(column.OptionsJson, JsonValueKind.Array);
        JsonShape(column.OptionDependsOnJson, JsonValueKind.Object);
        JsonShape(column.ControlSettingsJson, JsonValueKind.Object);
        JsonShape(column.FormatJson, JsonValueKind.Object);
        JsonShape(column.ValidationSettingsJson, JsonValueKind.Object);
        if (column.ValidationSettingsJson is not null)
        {
            using var settings=JsonDocument.Parse(column.ValidationSettingsJson);
            if(settings.RootElement.TryGetProperty("WritePolicy",out _) || settings.RootElement.TryGetProperty("AuditRole",out _))
                try { _=CodeGenerator.Api.CodeGeneration.Metadata.WritePolicyMetadata.Read(column); }
                catch(Exception ex) when(ex is JsonException or InvalidOperationException or ArgumentException) { throw new MetadataValidationException(ex.Message); }
        }
        if (column.OptionColumnsJson != original?.OptionColumnsJson && column.OptionColumnsJson is not null)
        {
            using var json = JsonDocument.Parse(column.OptionColumnsJson);
            var keys = new HashSet<string>(StringComparer.Ordinal);
            foreach (var item in json.RootElement.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object || !item.TryGetProperty("key", out var key) || key.ValueKind != JsonValueKind.String ||
                    string.IsNullOrWhiteSpace(key.GetString()) || !keys.Add(key.GetString()!))
                    throw new MetadataValidationException("Option columns must have unique fields.");
                if (item.TryGetProperty("width", out var width) && (width.ValueKind != JsonValueKind.Number || !width.TryGetInt32(out var size) || size <= 0))
                    throw new MetadataValidationException("Option column width must be positive.");
            }
        }
        if (column.OptionsJson != original?.OptionsJson && column.OptionsJson is not null)
        {
            using var json = JsonDocument.Parse(column.OptionsJson);
            var values = new HashSet<string>(StringComparer.Ordinal);
            foreach (var item in json.RootElement.EnumerateArray())
            {
                var option = item;
                if (item.ValueKind == JsonValueKind.Object && !item.TryGetProperty("Value", out option))
                    throw new MetadataValidationException("Static options must have a value.");
                if (option.ValueKind is not (JsonValueKind.String or JsonValueKind.Number or JsonValueKind.True or JsonValueKind.False) ||
                    string.IsNullOrWhiteSpace(option.ToString()) || !values.Add(option.ToString()))
                    throw new MetadataValidationException("Static option values must be nonempty and unique.");
            }
        }
        if (column.ControlSettingsJson != original?.ControlSettingsJson && column.ControlSettingsJson is not null)
        {
            using var json = JsonDocument.Parse(column.ControlSettingsJson);
            if (json.RootElement.TryGetProperty("Rows", out var rows) && (rows.ValueKind != JsonValueKind.Number || !rows.TryGetInt32(out var count) || count is < 1 or > 100))
                throw new MetadataValidationException("Rows must be between 1 and 100.");
        }
        if (column.FormatJson != original?.FormatJson && column.FormatJson is not null)
        {
            using var json = JsonDocument.Parse(column.FormatJson);
            if (json.RootElement.TryGetProperty("decimalPlaces", out var places) && (places.ValueKind != JsonValueKind.Number || !places.TryGetInt32(out var count) || count is < 0 or > 20))
                throw new MetadataValidationException("Decimal places must be between 0 and 20.");
            if (json.RootElement.TryGetProperty("currency", out var currency) && (currency.ValueKind != JsonValueKind.String || !Regex.IsMatch(currency.GetString()!, "^[A-Z]{3}$")))
                throw new MetadataValidationException("Currency must be a three-letter code.");
        }
    }

    public static void CheckCatalog(AppColumn value, AppColumn? original, IReadOnlyList<AppColumn> registered)
    {
        void Check(string? next, string? before, Func<AppColumn, string?> selector)
        {
            if (next is not null && next != before && !registered.Any(row => selector(row) == next))
                throw new MetadataValidationException("Select a registered configuration value.");
        }
        Check(value.SourceKey, original?.SourceKey, row => row.SourceKey);
        Check(value.ActionKey, original?.ActionKey, row => row.ActionKey);
        Check(value.ValueAdapterKey, original?.ValueAdapterKey, row => row.ValueAdapterKey);
    }
}
