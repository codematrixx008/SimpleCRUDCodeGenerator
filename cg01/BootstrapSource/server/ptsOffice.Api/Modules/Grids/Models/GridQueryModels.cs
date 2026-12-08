using System.Text.Json;
using ptsOffice.Api.Infrastructure.Http;

namespace ptsOffice.Api.Modules.Grids;

// Minimal catalog for Grid Preferences; the stored procedure owns query execution.
public sealed record GridMetadata(int GridId, int TableId, int RowIdColumnId, int? OpenTabId, int SchemaVersion, string ExecutionMode, string? ExecutionRouteKey);
public sealed record GridColumn(int GridId, int ColumnId, int TableId, string ColumnName, string DataType,
    string ColumnHeader, int ColumnOrder, bool IsHidden, bool IsLink);
internal sealed record GridTable(int TableId, string TableName, int PrimaryKeyColumnId, string TableLabel, string? SoftDeleteColumnName, bool IsStandardGridSource);
internal sealed record GridTableColumn(int ColumnId, int TableId, string ColumnName, string DataType);
internal sealed record GridSource(int SourceId, int GridId, int TableId, int? ParentSourceId, int? RelationId);
internal sealed record GridPhysicalColumn(int TableId, string ColumnName, string SqlType, bool IsUnique, bool IsNullable, bool IsTable);
internal sealed record GridCatalog(GridMetadata Grid, IReadOnlyList<GridColumn> Columns,
    IReadOnlyList<GridTable> Tables, IReadOnlyList<GridTableColumn> TableColumns,
    IReadOnlyList<GridSource> Sources, IReadOnlyList<GridPhysicalColumn> PhysicalColumns);

internal static class GridQueryInput
{
    internal static JsonElement Property(JsonElement element, string name)
    {
        if (element.ValueKind != JsonValueKind.Object)
            return default;
        foreach (var property in element.EnumerateObject())
            if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
                return property.Value;
        return default;
    }
    internal static int RequiredId(JsonElement element, string name)
    {
        var value = Property(element, name);
        if (value.ValueKind != JsonValueKind.Number || !value.TryGetInt32(out var id) || id <= 0)
            throw new ApiProblem(400, "Invalid " + name);
        return id;
    }
}
