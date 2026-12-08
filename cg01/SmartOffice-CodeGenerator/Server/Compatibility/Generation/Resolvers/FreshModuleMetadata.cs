using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>Canonical Project seed for the captured committed module. Never upgrades an installed database.</summary>
internal static class FreshModuleMetadata
{
    internal static string Render(ResolvedModuleContract contract)
    {
        var snapshot = contract.Metadata;
        var doc = snapshot.Layout.Document;
        if (doc.AppPages.Length != 1 || doc.AppPages[0].PrimaryTableID != snapshot.Table.TableId)
            throw new GenerationException("FRESH_METADATA_SCOPE", "Only the selected committed module scope may be seeded.");
        var lines = new List<string> {
            "-- Scope  : Project", "-- Module : " + snapshot.Table.TableName + "Metadata",
            "-- Canonical fresh installation only. Final Save already owns the common working database.",
            "SET XACT_ABORT ON;", "BEGIN TRANSACTION;"
        };
        void Insert(string table, object row, string keys, string fields)
        {
            var json = JsonSerializer.SerializeToElement(row);
            string Value(string key) => Literal(json.GetProperty(key));
            var predicate = string.Join(" OR ", keys.Split(' ').Select(key => "[" + key + "] = " + Value(key)));
            lines.Add($"IF EXISTS (SELECT 1 FROM dbo.[{table}] WHERE {predicate}) THROW 51980, N'Fresh metadata identity collision: {table}.', 1;");
            var columns = fields.Split(' ');
            lines.Add($"INSERT dbo.[{table}] ({string.Join(", ", columns.Select(key => "[" + key + "]"))}) VALUES ({string.Join(", ", columns.Select(Value))});");
        }
        Insert("AppTables", snapshot.Table, "TableId TableName", "TableId TableName PrimaryKeyColumnId TableLabel SoftDeleteColumnName IsStandardGridSource");
        foreach (var column in snapshot.Layout.Columns.Where(c => c.TableId == snapshot.Table.TableId).OrderBy(c => c.ColumnId))
        {
            if (column.ChoiceGroupId is { } groupId)
                lines.Add($"IF NOT EXISTS (SELECT 1 FROM dbo.AppChoicesGroups WHERE Id={groupId} AND IsDeleted=0) THROW 51981, N'Required numeric choice group is missing.', 1;");
            Insert("AppColumns", column, "ColumnId", "ColumnId TableId ColumnName DataType FieldName ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroupId ChoiceValueMode ActionKey");
            Insert("AppColumnProperties", column, "ColumnId", "TableId ColumnId ValueAdapterKey Placeholder PlaceholderKey HelpText HelpTextKey Min Max Step IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode OptionColumnsJson OptionDependsOnJson OptionsJson FormatJson ControlSettingsJson ValidationSettingsJson");
        }
        foreach (var page in doc.AppPages.OrderBy(p => p.PageID))
            Insert("AppPages", page, "PageID PageKey", "PageID PageName PageTitle PageKey PrimaryTableID ShowInMenu SortOrder IsActive");
        // Grid and child-tab references form a cycle. Install the optional navigation FK last.
        foreach (var grid in doc.AppGrids.OrderBy(g => g.GridID))
            Insert("AppGrids", grid with { OpenTabId = null }, "GridID", "GridID TableID RowIdColumnId OpenTabId SchemaVersion ExecutionMode ExecutionRouteKey");
        foreach (var tab in doc.AppTabs.Tabs.Concat(doc.AppTabs.ChildTabs).OrderBy(t => t.TabID))
            Insert("AppTabs", tab, "TabID", "TabID TabName TabTitle TabType SortOrder FormID GridID IsVisible IsActive");
        foreach (var grid in doc.AppGrids.Where(g => g.OpenTabId is not null).OrderBy(g => g.GridID))
            lines.Add($"UPDATE dbo.AppGrids SET OpenTabId={SqlLiteralSerializer.Number(grid.OpenTabId)} WHERE GridID={grid.GridID};");
        foreach (var section in doc.AppSections.OrderBy(s => s.SectionID))
            Insert("AppSections", section, "SectionID", "SectionID SectionName SectionTitle SectionType FormID GridID SortOrder IsCollapsible DefaultExpanded IsVisible");
        var layouts = doc.AppLayoutMappings.ToDictionary(l => l.LayoutID);
        foreach (var layout in doc.AppLayoutMappings.OrderBy(l => DesignerHierarchyWriter.Depth(l, layouts)).ThenBy(l => l.LayoutID))
            Insert("AppLayoutMappings", layout, "LayoutID", "LayoutID LayoutType ParentLayoutID PageID TabID SectionID ColumnID PositionIndex RowNo ColumnNo RowSpan ColSpan");
        foreach (var properties in doc.AppLayoutProperties.OrderBy(p => p.LayoutID))
            Insert("AppLayoutProperties", new { properties.LayoutID, LayoutSettingsJson = properties.Settings.GetRawText() }, "LayoutID", "LayoutID LayoutSettingsJson");
        foreach (var source in doc.AppGridSources.OrderBy(s => s.SourceID))
        {
            if (source.ParentSourceId is not null || source.RelationId is not null)
                throw new GenerationException("FRESH_METADATA_SCOPE", "Related grid sources require the separately reviewed integration contract.");
            Insert("AppGridSources", source, "SourceID", "SourceID GridID TableID ParentSourceId RelationId");
        }
        foreach (var column in doc.AppGridColumns.OrderBy(c => c.GridID).ThenBy(c => c.ColumnID))
        {
            // Composite row identity: both key fields must match to collide.
            var data = JsonSerializer.SerializeToElement(column);
            lines.Add($"IF EXISTS (SELECT 1 FROM dbo.AppGridColumns WHERE GridID={column.GridID} AND ColumnID={column.ColumnID}) THROW 51980, N'Fresh grid column identity collision.', 1;");
            const string fields = "GridID ColumnID ColumnHeader ColumnOrder IsHidden IsLink DisplayType RendererKey ColumnWidth MinWidth Align HeaderAlignment Searchable OptionsJson Pinned ValueKind FormatJson";
            lines.Add($"INSERT dbo.AppGridColumns ({string.Join(", ", fields.Split(' ').Select(k => "[" + k + "]"))}) VALUES ({string.Join(", ", fields.Split(' ').Select(k => Literal(data.GetProperty(k))))});");
        }
        foreach (var action in doc.ToolbarActions.OrderBy(a => a.ChildTabId).ThenBy(a => a.SectionId, StringComparer.Ordinal).ThenBy(a => a.ActionOrder))
        {
            lines.Add($"IF EXISTS (SELECT 1 FROM dbo.ToolbarActions WHERE ChildTabId={action.ChildTabId} AND SectionId={SqlLiteralSerializer.Text(action.SectionId)} AND ActionId={action.ActionId}) THROW 51980, N'Fresh toolbar identity collision.', 1;");
            lines.Add($"INSERT dbo.ToolbarActions (ChildTabId, SectionId, ActionId, ActionOrder, IsVisible) VALUES ({action.ChildTabId}, {SqlLiteralSerializer.Text(action.SectionId)}, {action.ActionId}, {action.ActionOrder}, {SqlLiteralSerializer.Bit(action.IsVisible)});");
        }
        lines.Add("COMMIT TRANSACTION;");
        lines.Add("GO");
        return string.Join("\n", lines) + "\n";
    }

    private static string Literal(JsonElement value) => value.ValueKind switch {
        JsonValueKind.Null => "NULL", JsonValueKind.String => SqlLiteralSerializer.Text(value.GetString()),
        JsonValueKind.Number when value.TryGetInt32(out var number) => SqlLiteralSerializer.Number(number),
        JsonValueKind.True => "1", JsonValueKind.False => "0",
        _ => throw new GenerationException("FRESH_METADATA_VALUE", "Unsupported committed metadata literal.")
    };
}
