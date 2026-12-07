using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Generation.Targets;
using CodeGenerator.Api.Models.Generation;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>Only the reviewed physical Country/Department contracts are supported in P13's first increment.</summary>
public sealed class SqlGenerationResolver(ReactListTargetProvider targets, TypeScriptModelResolver models, SqlPhysicalContractProvider physicalContracts)
{
    public SqlGenerationModel Resolve(string moduleId, FormSchemaSnapshot snapshot, ModuleGenerationSelection selection)
    {
        var page = snapshot.Document.AppPages.SingleOrDefault(p => p.PageID == selection.PageId);
        if (page?.PrimaryTableID is null) throw Invalid("SQL generation requires a reviewed primary table.");
        var target = targets.Resolve(page.PrimaryTableID.Value);
        var physical = physicalContracts.Resolve(target.TableId);
        if (target.ModuleName != physical.TableName || target.ModuleKey != physical.ModuleId ||
            target.GridId != physical.GridId || target.RowIdColumnId != physical.RowIdColumnId ||
            target.ModuleKey != moduleId || selection.ModuleId != moduleId || target.PageId != selection.PageId)
            throw Invalid("Module, table and page identities do not match.");
        _ = models.Resolve(snapshot, new(selection.PageId, target.DetailTabId, selection.ExpectedRevision));
        var document = snapshot.Document;
        var grid = document.AppGrids.SingleOrDefault(g => g.GridID == target.GridId);
        if (grid is null || grid.TableID != target.TableId || grid.RowIdColumnId != target.RowIdColumnId ||
            grid.OpenTabId != target.DetailTabId || grid.SchemaVersion < 1)
            throw Invalid("Reviewed GridID contract changed.");
        var columns = snapshot.Columns.Where(c => c.TableId == target.TableId).OrderBy(c => c.ColumnId).ToArray();
        var gridColumns = document.AppGridColumns.Where(c => c.GridID == grid.GridID)
            .OrderBy(c => c.ColumnOrder).ThenBy(c => c.ColumnID).ToArray();
        if (gridColumns.Length == 0 || !gridColumns.Any(c => c.ColumnID == grid.RowIdColumnId) ||
            gridColumns.Select(c => c.ColumnID).Distinct().Count() != gridColumns.Length ||
            gridColumns.Any(c => !columns.Any(column => column.ColumnId == c.ColumnID) || c.ColumnOrder < 0))
            throw Invalid("Grid columns must refer to unique reviewed primary-table columns and include the row ID.");
        var sources = document.AppGridSources.Where(s => s.GridID == grid.GridID).ToArray();
        if (sources.Length != 1 || sources[0].SourceID != target.GridId || sources[0].TableID != target.TableId ||
            sources[0].ParentSourceId is not null || sources[0].RelationId is not null)
            throw Invalid("Only the reviewed single-table GridID source is supported.");
        var source = sources[0];
        static string N(int? n) => SqlLiteralSerializer.Number(n);
        static string S(string? value) => SqlLiteralSerializer.Text(value);
        static string B(bool value) => SqlLiteralSerializer.Bit(value);
        static string Values(params string[] values) => string.Join(", ", values);
        var statements = new List<string>
        {
            $"IF OBJECT_ID(N'dbo.{target.ModuleName}', N'U') IS NULL THROW 51000, N'Create the reviewed physical table first.', 1;",
            $"IF EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId = {N(target.TableId)} OR TableName = {S(target.ModuleName)}) THROW 51001, N'Table metadata already exists; use a reviewed upgrade.', 1;",
            $"INSERT dbo.AppTables (TableId, TableName, PrimaryKeyColumnId, TableLabel, SoftDeleteColumnName) VALUES ({Values(N(target.TableId), S(target.ModuleName), N(target.RowIdColumnId), S(target.Title), "NULL")});"
        };
        foreach (var column in columns)
            statements.Add($"INSERT dbo.AppColumns (ColumnId, TableId, ColumnName, DataType) VALUES ({Values(N(column.ColumnId), N(column.TableId), S(column.ColumnName), S(column.DataType))});");
        statements.Add($"INSERT dbo.AppGrids (GridId, TableId, RowIdColumnId, OpenTabId, SchemaVersion) VALUES ({Values(N(grid.GridID), N(grid.TableID), N(grid.RowIdColumnId), N(grid.OpenTabId), N(grid.SchemaVersion))});");
        statements.Add($"INSERT dbo.AppGridSources (SourceId, GridId, TableId, ParentSourceId, RelationId) VALUES ({Values(N(source.SourceID), N(source.GridID), N(source.TableID), N(source.ParentSourceId), N(source.RelationId))});");
        foreach (var column in gridColumns)
        {
            ValidateGridText(column.ColumnHeader, 150); ValidateGridText(column.DisplayType, 32);
            ValidateGridText(column.RendererKey, 60); ValidateGridText(column.Align, 10);
            ValidateGridText(column.HeaderAlignment, 10); ValidateGridText(column.Pinned, 10);
            ValidateGridText(column.ValueKind, 24);
            if (column.ColumnHeader is null || column.DisplayType is null || column.Align is not (null or "left" or "center" or "right"))
                throw Invalid("Invalid grid presentation values.");
            ValidateJson(column.OptionsJson); ValidateJson(column.FormatJson);
            statements.Add("INSERT dbo.AppGridColumns (GridId, ColumnId, ColumnHeader, ColumnOrder, IsHidden, IsLink, DisplayType, RendererKey, ColumnWidth, MinWidth, Align, HeaderAlignment, Searchable, OptionsJson, Pinned, ValueKind, FormatJson) VALUES (" +
                Values(N(column.GridID), N(column.ColumnID), S(column.ColumnHeader), N(column.ColumnOrder), B(column.IsHidden), B(column.IsLink), S(column.DisplayType), S(column.RendererKey), N(column.ColumnWidth), N(column.MinWidth), S(column.Align), S(column.HeaderAlignment), B(column.Searchable), S(column.OptionsJson), S(column.Pinned), S(column.ValueKind), S(column.FormatJson)) + ");");
        }
        return new(moduleId, target.ModuleName, target.TableId, target.GridId,
            physical.TableFileName, physical.Definitions, statements, columns.Length,
            physical.GridProcedure, physical.OptionProcedure, physical.OptionSource);
    }

    private static void ValidateGridText(string? value, int maximum)
    {
        if (value?.Length > maximum) throw Invalid("Grid metadata exceeds the SQL column width.");
    }
    private static void ValidateJson(string? value)
    {
        if (value is null) return;
        try
        {
            using var parsed = JsonDocument.Parse(value);
            if (parsed.RootElement.ValueKind is not (JsonValueKind.Object or JsonValueKind.Array))
                throw Invalid("SQL Server 2019 grid JSON must be an object or array.");
        }
        catch (JsonException) { throw Invalid("Invalid grid JSON."); }
    }
    private static GenerationException Invalid(string message) => new("SQL_CONTRACT", message);
}
