using CodeGenerator.Api.Generation.Resolvers;
using System.Text.Json;

namespace CodeGenerator.Api.Generation.Models;

// Closed value tree: metadata can supply data, never executable TypeScript.
public abstract record TsValue;
public sealed record TsString(string Value) : TsValue;
public sealed record TsNumber(string Value) : TsValue;
public sealed record TsBoolean(bool Value) : TsValue;
public sealed record TsNull : TsValue;
public sealed record TsArray(IReadOnlyList<TsValue> Values) : TsValue;
public sealed record TsObject(IReadOnlyList<TsProperty> Properties) : TsValue;
public sealed record TsProperty(string Name, TsValue Value);
public sealed record ValidationRuleGenerationModel(string Rule, TsObject Arguments, string? Message = null);
public sealed record FormFieldGenerationModel(int ColumnId, string FieldName, int DisplayOrder,
    IReadOnlyList<TsProperty> Properties, string? AdapterKey, IReadOnlyList<ValidationRuleGenerationModel> Validations);
public sealed record TargetModuleContract(int TableId, string RelativePath, string ModelType, string? ModelImport,
    string SchemaExport, string? FieldsExport, string? AdaptersExport, string[] ModelFields,
    string[] AllowedSources, string[] AllowedActions, int[] AllowedChoiceGroupIds, PreservedPatternContract? PreservedPattern = null,
    string[]? ExternalOptionFields = null, ReviewedRegionContract? Region = null, bool Standard = false);
public sealed record ReviewedRegionContract(string SourceHash, int Start, int Length, ReviewedFieldGuard[] Guards,
    ReviewedVirtualField[] VirtualFields, ReviewedExpression[] Expressions, string[] AdapterFields);
public sealed record ReviewedFieldGuard(string FieldName, int ColumnId, JsonElement Properties, bool Exact = false, ReviewedPlacementLabel? Placement = null);
public sealed record ReviewedPlacementLabel(string BaseHeader, string BaseLabelKey, string Header, string LabelKey);
public sealed record ReviewedVirtualField(string FieldName, JsonElement Properties);
public sealed record ReviewedExpression(string FieldName, string Property, string Expression);
public sealed record PreservedPatternContract(string FieldName, string Pattern, string Flags, string Message);
public sealed record FormSchemaGenerationModel(TargetModuleContract Target, IReadOnlyList<FormFieldGenerationModel> Fields, IReadOnlyList<ResolvedImport>? PlannedImports = null);
public sealed record FormArrayTemplateModel(IReadOnlyList<string> Fields);
public sealed record FormSchemaTemplateModel(string Imports, string SchemaExport, string ModelType, string FieldsExport,
    IReadOnlyList<string> Fields, bool HasRules, string Rules, bool HasAdapters, string AdaptersExport, string Adapters);
public sealed class GenerationException(string code, string message) : Exception(message)
{
    public string Code { get; } = code;
}
