namespace CodeGenerator.Api.Models;

[System.Text.Json.Serialization.JsonUnmappedMemberHandling(System.Text.Json.Serialization.JsonUnmappedMemberHandling.Disallow)]
public sealed class AppColumn
{
    public int ColumnId { get; set; }
    public int TableId { get; set; }
    public string ColumnName { get; set; } = string.Empty;
    public string DataType { get; set; } = string.Empty;
    public string? FieldName { get; set; }
    public string? ColumnHeader { get; set; }
    public string? LabelKey { get; set; }
    public string? ControlType { get; set; }
    public string? ValueKind { get; set; }
    public bool? IsRequired { get; set; }

    // Explicit SQL metadata, not UI requiredness or physical catalog inference.
    public string? SqlDataType { get; set; }
    public bool? SqlIsNullable { get; set; }
    public bool? SqlIsIdentity { get; set; }
    public string? SqlDefaultExpression { get; set; }
    public bool? SqlIsComputed { get; set; }
    public string? SqlComputedExpression { get; set; }
    public bool? SqlIsRowVersion { get; set; }
    public int? SqlScale { get; set; }
    public int? Length { get; set; }
    public int? Precision { get; set; }
    public bool? IsReadOnly { get; set; }
    public bool? IsHidden { get; set; }
    public bool? IncludedInForm { get; set; }
    public string? SourceKey { get; set; }
    [System.Text.Json.Serialization.JsonNumberHandling(System.Text.Json.Serialization.JsonNumberHandling.Strict)]
    public int? ChoiceGroupId { get; set; }
    public string? ChoiceValueMode { get; set; }
    public string? ActionKey { get; set; }
    public string? ValueAdapterKey { get; set; }
    public string? Placeholder { get; set; }
    public string? PlaceholderKey { get; set; }
    public string? HelpText { get; set; }
    public string? HelpTextKey { get; set; }
    public string? Min { get; set; }
    public string? Max { get; set; }
    public string? Step { get; set; }
    public bool? IsDisabled { get; set; }
    public bool? Clearable { get; set; }
    public bool? Searchable { get; set; }
    public bool? Creatable { get; set; }
    public string? OptionLoadingMode { get; set; }
    public string? OptionSearchMode { get; set; }
    public string? OptionColumnsJson { get; set; }
    public string? OptionDependsOnJson { get; set; }
    public string? OptionsJson { get; set; }
    public string? FormatJson { get; set; }
    public string? ControlSettingsJson { get; set; }
    public string? ValidationSettingsJson { get; set; }
}
