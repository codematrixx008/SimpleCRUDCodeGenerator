using System.Text.Json;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

public sealed record ExactNumberMetadata(string Kind, int? Precision, int? Scale, bool Percent)
{
    internal static ExactNumberMetadata? Resolve(AppColumn c)
    {
        if (c.ValidationSettingsJson is null) return null;
        using var doc = JsonDocument.Parse(c.ValidationSettingsJson);
        var root = doc.RootElement;
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("ExactNumber", out var exact)) return null;
        InvalidOperationException Invalid() => new($"{c.ColumnName}: unsupported exact-number metadata (D009). TableID={c.TableId}, ColumnID={c.ColumnId}; logical={c.DataType}, SQL={c.SqlDataType ?? "missing"}, precision={c.Precision?.ToString() ?? "missing"}, scale={c.SqlScale?.ToString() ?? "missing"}. Review explicit storage flags and ExactNumber/control settings.");
        if (root.EnumerateObject().Any(p => p.Name is not ("ExactNumber" or "EmptyValue")) ||
            root.EnumerateObject().Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() != root.EnumerateObject().Count() ||
            (root.TryGetProperty("EmptyValue", out var empty) && (empty.ValueKind != JsonValueKind.Null || c.SqlIsNullable != true)) ||
            exact.ValueKind != JsonValueKind.Object || !exact.TryGetProperty("kind", out var kind) || kind.ValueKind != JsonValueKind.String ||
            exact.EnumerateObject().Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() != exact.EnumerateObject().Count() ||
            c.SqlIsNullable is null || c.SqlIsIdentity != false || c.SqlIsComputed != false || c.SqlIsRowVersion != false ||
            c.SqlDefaultExpression is not null || c.ValueAdapterKey is not null || c.Min is not null || c.Max is not null || c.Step is not null ||
            c.SourceKey is not null || c.ChoiceGroupId is not null || c.OptionsJson is not null || c.FormatJson is not null || c.Length is not null)
            throw Invalid();
        if (kind.GetString() == "bigint" && c.DataType == "integer" && c.SqlDataType == "bigint" && c.ControlType == "NUM" &&
            exact.EnumerateObject().Count() == 1 && c.Precision is null && c.SqlScale is null)
            return new("bigint", null, null, false);
        if (kind.GetString() == "decimal" && c.DataType == "decimal" && c.SqlDataType is "decimal" or "numeric" &&
            c.ControlType is "NUM" or "DEC" or "CUR" or "PCT" && c.Precision is >= 1 and <= 28 && c.SqlScale is int scale &&
            scale >= 0 && scale <= c.Precision.Value && exact.TryGetProperty("scale", out var registeredScale) &&
            registeredScale.ValueKind == JsonValueKind.Number && registeredScale.TryGetInt32(out var s) && s == scale &&
            exact.EnumerateObject().All(p => p.Name is "kind" or "scale" or "percent"))
        {
            var percent = exact.TryGetProperty("percent", out var value);
            if (percent && value.ValueKind != JsonValueKind.True || (c.ControlType == "PCT") != percent) throw Invalid();
            return new("decimal", c.Precision, scale, percent);
        }
        throw Invalid();
    }
    internal object SchemaValue() => Kind == "bigint" ? new { kind = Kind } :
        Percent ? new { kind = Kind, scale = Scale, percent = true } : new { kind = Kind, scale = Scale };
}
