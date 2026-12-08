namespace CodeGenerator.Api.Generation.Models;

// Physical DDL is a reviewed contract, not inferred from presentation metadata.
public sealed record SqlGenerationModel(string ModuleId, string TableName, int TableId, int GridId,
    string TableFileName, IReadOnlyList<string> Definitions, IReadOnlyList<string> SeedStatements,
    int ColumnCount, string GridProcedure, string OptionProcedure, string OptionSource);
public sealed record SqlTemplateModel(string TableName, IReadOnlyList<string> Definitions,
    IReadOnlyList<string> Statements);
