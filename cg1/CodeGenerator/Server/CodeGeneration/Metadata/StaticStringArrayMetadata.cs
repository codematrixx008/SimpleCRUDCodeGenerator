using CodeGenerator.Api.Designer.Metadata;
using CodeGenerator.Api.Services;
using System.Text.Json;
using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.CodeGeneration.Metadata;

// Reviewed legacy multi-select contract: logical string[] over physical JSON text.
// No runtime catalog lookup, module name, or inferred dynamic option policy.
public sealed record StaticStringArrayMetadata(string LogicalPropertyName, string[] AllowedValues, int StorageLength)
{
    public int MaxSelections => AllowedValues.Length;

    internal static StaticStringArrayMetadata? Resolve(AppColumn c, string wire)
    {
        if (c.ControlType is not ("MCB" or "MSL")) return null;
        InvalidOperationException Invalid(string reason) => new($"CG_REBUILD_METADATA: {c.ColumnName}: static JSON collection {reason}.");
        if (c.DataType != "text" || c.SqlDataType != "nvarchar" || c.SqlIsNullable != false ||
            c.SqlIsIdentity != false || c.SqlIsComputed != false || c.SqlIsRowVersion != false ||
            c.Length is not (> 1 and <= 4000))
            throw Invalid("requires explicit non-null NVARCHAR storage and registered physical length");
        if (c.OptionsJson is null || c.SourceKey is not null || c.ChoiceGroupId is not null || c.ChoiceValueMode is not null ||
            c.ValueAdapterKey is not null || c.ActionKey is not null || c.ControlSettingsJson is not null ||
            c.ValidationSettingsJson is not null || c.OptionColumnsJson is not null || c.OptionDependsOnJson is not null ||
            c.FormatJson is not null || c.Creatable == true || c.IsRequired == true || c.IsReadOnly == true || c.IsDisabled == true ||
            c.ValueKind is not null || c.Min is not null || c.Max is not null || c.Step is not null || c.Precision is not null)
            throw Invalid("requires plain static string options; advanced policies need review");
        if (c.SqlDefaultExpression is null || !FormInitialValues.TryLiteral(c.DataType, c.SqlDataType, c.SqlDefaultExpression, out var literal) ||
            JsonSerializer.Deserialize<string>(literal) != "[]")
            throw Invalid("requires an explicit literal empty-array SQL default");
        var logical = char.ToUpperInvariant(wire[0]) + wire[1..];
        if (logical.Equals(c.ColumnName, StringComparison.OrdinalIgnoreCase))
            throw Invalid("requires separate logical and physical property names");
        try
        {
            using var doc = JsonDocument.Parse(c.OptionsJson);
            if (doc.RootElement.ValueKind != JsonValueKind.Array || doc.RootElement.GetArrayLength() == 0)
                throw Invalid("requires nonempty static options");
            var values = new List<string>();
            foreach (var option in doc.RootElement.EnumerateArray())
            {
                var value = option;
                if (option.ValueKind == JsonValueKind.Object)
                {
                    var properties = option.EnumerateObject().ToArray();
                    if (properties.Select(p => p.Name).Distinct(StringComparer.Ordinal).Count() != properties.Length ||
                        properties.Any(p => p.Name is not ("Value" or "Label" or "LabelKey" or "Disabled") ||
                            ((p.Name is "Label" or "LabelKey") && p.Value.ValueKind != JsonValueKind.String) ||
                            (p.Name == "Disabled" && p.Value.ValueKind != JsonValueKind.False)) ||
                        !option.TryGetProperty("Value", out value)) throw Invalid("has unsupported or disabled option metadata");
                }
                if (value.ValueKind != JsonValueKind.String || string.IsNullOrEmpty(value.GetString()))
                    throw Invalid("requires nonempty string option values");
                values.Add(value.GetString()!);
            }
            if (values.Distinct(StringComparer.Ordinal).Count() != values.Count) throw Invalid("has duplicate option values");
            if (JsonSerializer.Serialize(values.OrderBy(v => v, StringComparer.Ordinal)).Length > c.Length.Value)
                throw Invalid("option set exceeds registered JSON storage length");
            return new(logical, values.ToArray(), c.Length.Value);
        }
        catch (JsonException) { throw Invalid("has malformed options JSON"); }
    }
}
