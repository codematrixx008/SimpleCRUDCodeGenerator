using CodeGenerator.Api.Models.Designer;

namespace CodeGenerator.Api.Models.Generation;

/// <summary>Committed layout and column metadata read under the same transaction.</summary>
public sealed record FormSchemaSnapshot(DesignerDocument Document, AppColumn[] Columns);
