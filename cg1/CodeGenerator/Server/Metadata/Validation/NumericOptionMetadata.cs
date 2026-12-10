using CodeGenerator.Api.Models;

namespace CodeGenerator.Api.Services;

internal static class NumericOptionMetadata
{
    internal static bool SupportsNumericOptionAdapter(AppColumn c) =>
        c.ValueAdapterKey == "NullableNumericOption" && c.DataType == "integer" && c.SqlDataType == "int" &&
        c.OptionsJson is null &&
        ((c.ControlType is "DRP" or "DDL" or "CMB" or "CHS" or "GCB" or "LKP" or "ELK") && !string.IsNullOrWhiteSpace(c.SourceKey) && c.ChoiceGroupId is null ||
         (c.ControlType is "DRP" or "DDL" or "CMB" or "CHS" or "GCB") && c.SourceKey is null && c.ChoiceGroupId is > 0 && c.ChoiceValueMode == "id");
}
