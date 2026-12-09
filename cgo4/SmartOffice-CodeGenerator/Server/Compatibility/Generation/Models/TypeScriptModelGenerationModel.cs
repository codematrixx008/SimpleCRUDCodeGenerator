namespace CodeGenerator.Api.Generation.Models;

// API shape is a reviewed target contract; UI requiredness is not SQL/API nullability.
public sealed record TypeScriptModelFieldContract(int ColumnId, string PhysicalName, string FieldName,
    string DataType, bool Nullable, string? DefaultKind = null, int? PhysicalMaxLength = null, int? PhysicalMinLength = null, string? WireType = null, string? SafeDefaultLiteral = null);
public sealed record TypeScriptModelTargetContract(int TableId, string ModuleName, string RelativePath,
    TypeScriptModelFieldContract[] FormFields, TypeScriptModelFieldContract[] EntityFields, bool HasRowVersion);
public sealed record TypeScriptModelField(string Name, string Type, string? DefaultLiteral = null);
public sealed record TypeScriptModelGenerationModel(TypeScriptModelTargetContract Target,
    IReadOnlyList<TypeScriptModelField> FormFields, IReadOnlyList<TypeScriptModelField> EntityFields, bool Standard = false);
