namespace CodeGenerator.Api.Models;

public sealed record ValidatorParameter(string Name, string Type, bool Required);

public sealed record ValidatorDefinition(
    string ValidationId,
    string Label,
    string Category,
    string[] ValueTypes,
    string Execution,
    string MessageKey,
    ValidatorParameter[] Parameters,
    bool RequiresDataContext);

public sealed record ValidationCatalog(string SchemaVersion, ValidatorDefinition[] Validators);

public sealed record ColumnValidationSettings(int TableId, int ColumnId, string? ValidationSettingsJson);
