using System.Text.Json;
using CodeGenerator.Api.Generation.Models;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Generation;
using CodeGenerator.Api.Repositories;

namespace CodeGenerator.Api.Generation.Resolvers;

/// <summary>Scoped metadata deployment. Replacement mode changes selected page placements and grid presentation;
/// the default existing-database path never removes rows or changes structural identities.</summary>
internal static class SqlMetadataDeployment
{
    public static string Render(SqlGenerationModel model, FormSchemaSnapshot snapshot, bool replaceStructure = false, bool dec01Existing = false)
    {
        if (dec01Existing && (replaceStructure || model.ModuleId != "departments" || model.TableId != 8380 || model.GridId != 1011))
            throw new GenerationException("SQL_DEPLOYMENT_SCOPE", "Dec01 metadata supports existing Department identities only.");
        var doc = snapshot.Document;
        var page = doc.AppPages.Single();
        var tabs = doc.AppTabs.Tabs.Concat(doc.AppTabs.ChildTabs).OrderBy(t => t.TabID).ToArray();
        var layouts = doc.AppLayoutMappings.ToDictionary(l => l.LayoutID);
        if (page.PrimaryTableID != model.TableId || doc.AppGrids.Length != 1 ||
            doc.AppGrids[0].GridID != model.GridId || layouts.Count == 0 ||
            doc.AppGridColumns.Any(c => c.GridID != model.GridId) ||
            doc.AppGridSources.Any(c => c.GridID != model.GridId) ||
            doc.AppLayoutProperties.Select(p => p.LayoutID).Distinct().Count() != doc.AppLayoutProperties.Length ||
            layouts.Values.Count(l => l.PageID == page.PageID && l.ParentLayoutID is null) != 1 ||
            doc.AppLayoutProperties.Any(p => !layouts.ContainsKey(p.LayoutID)) ||
            layouts.Keys.Any(id => id <= 0) || tabs.Any(t => t.TabID <= 0 || t.GridID is int gridId && gridId != model.GridId) ||
            doc.AppSections.Any(s => s.SectionID <= 0 || s.GridID is int gridId && gridId != model.GridId) ||
            layouts.Values.Any(l => l.ColumnID is int columnId && !snapshot.Columns.Any(c => c.TableId == model.TableId && c.ColumnId == columnId)))
            throw new GenerationException("SQL_DEPLOYMENT_SCOPE", "Only a reviewed single-page, single-grid snapshot can be deployed.");
        foreach (var layout in layouts.Values)
            _ = DesignerHierarchyWriter.Depth(layout, layouts);
        var statements = new List<string>();
        var layoutTable = $"#DeploymentLayout{page.PageID}";
        void Require(string predicate, string message) => statements.Add($"IF {predicate} THROW 51020, N'{message}', 1;");
        Require("DB_ID() <= 4", "Select a user database.");
        Require("OBJECT_ID(N'dbo.AppLayoutProperties', N'U') IS NULL", "Install the approved Designer extension first.");
        Require($"NOT EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId = {model.TableId} AND TableName = {SqlLiteralSerializer.Text(model.TableName)})", "Reviewed table identity is missing.");
        Require($"NOT EXISTS (SELECT 1 FROM dbo.AppPages WHERE PageID = {page.PageID} AND PrimaryTableID = {model.TableId})", "Reviewed page identity is missing.");
        Require($"NOT EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridId = {model.GridId} AND TableId = {model.TableId} AND RowIdColumnId = {doc.AppGrids[0].RowIdColumnId} AND OpenTabId = {doc.AppGrids[0].OpenTabId})", "Reviewed grid identity or detail target differs.");
        if (dec01Existing)
        {
            Require("NOT EXISTS (SELECT 1 FROM dbo.AppTables WHERE TableId = 8380 AND TableName = N'Department' AND PrimaryKeyColumnId = 83801 AND IsStandardGridSource = 1)", "Department standard source is not registered.");
            Require("NOT EXISTS (SELECT 1 FROM dbo.AppGrids WHERE GridId = 1011 AND ExecutionMode = 'Standard' AND ExecutionRouteKey IS NULL)", "Department standard grid routing differs.");
        }
        // Materialize the target tree under the transaction's serializable isolation.
        statements.Add($";WITH LayoutTree AS (SELECT LayoutID FROM dbo.AppLayoutMappings WHERE PageID = {page.PageID} AND ParentLayoutID IS NULL UNION ALL SELECT c.LayoutID FROM dbo.AppLayoutMappings c JOIN LayoutTree p ON c.ParentLayoutID = p.LayoutID) SELECT LayoutID INTO {layoutTable} FROM LayoutTree OPTION (MAXRECURSION 64);");
        string Ids(IEnumerable<int> ids) => string.Join(", ", ids.OrderBy(id => id));
        Require($"(SELECT COUNT(*) FROM dbo.AppLayoutMappings WHERE PageID = {page.PageID} AND ParentLayoutID IS NULL) <> 1", "Destination must have exactly one reviewed page root.");
        if (replaceStructure)
            Require($"EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE LayoutID IN ({Ids(layouts.Keys)}) AND LayoutID NOT IN (SELECT LayoutID FROM {layoutTable}))", "A proposed layout identity belongs to another page.");
        else
            Require($"(SELECT COUNT(*) FROM {layoutTable}) <> {layouts.Count} OR EXISTS (SELECT 1 FROM {layoutTable} WHERE LayoutID NOT IN ({Ids(layouts.Keys)}))", "Layout identities differ; structural migration required.");
        var columns = snapshot.Columns.Where(c => c.TableId == model.TableId).OrderBy(c => c.ColumnId).ToArray();
        if (columns.Length == 0 || doc.AppGridColumns.Length == 0)
            throw new GenerationException("SQL_DEPLOYMENT_SCOPE", "Missing committed column metadata.");
        Require($"(SELECT COUNT(*) FROM dbo.AppColumns WHERE TableId = {model.TableId}) <> {columns.Length} OR EXISTS (SELECT 1 FROM dbo.AppColumns WHERE TableId = {model.TableId} AND ColumnId NOT IN ({Ids(columns.Select(c => c.ColumnId))}))", "Column identities differ; physical migration required.");
        if (!replaceStructure) Require($"(SELECT COUNT(*) FROM dbo.AppGridColumns WHERE GridId = {model.GridId}) <> {doc.AppGridColumns.Length} OR EXISTS (SELECT 1 FROM dbo.AppGridColumns WHERE GridId = {model.GridId} AND ColumnId NOT IN ({Ids(doc.AppGridColumns.Select(c => c.ColumnID))}))", "Grid column identities differ; structural migration required.");
        Require($"(SELECT COUNT(*) FROM dbo.AppGridSources WHERE GridId = {model.GridId}) <> 1 OR NOT EXISTS (SELECT 1 FROM dbo.AppGridSources WHERE GridId = {model.GridId} AND SourceId = {model.GridId} AND TableId = {model.TableId} AND ParentSourceId IS NULL AND RelationId IS NULL)", "Grid source identity differs.");
        foreach (var c in columns)
        {
            Require($"NOT EXISTS (SELECT 1 FROM dbo.AppColumns WHERE TableId = {model.TableId} AND ColumnId = {c.ColumnId} AND ColumnName = {SqlLiteralSerializer.Text(c.ColumnName)} AND DataType = {SqlLiteralSerializer.Text(c.DataType)})", "Physical column contract differs.");
            Update(statements, "AppColumns", c, ["TableId", "ColumnId"], "FieldName ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroupId ChoiceValueMode ActionKey");
            const string extensionFields = "ValueAdapterKey Placeholder PlaceholderKey HelpText HelpTextKey Min Max Step IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode OptionColumnsJson OptionDependsOnJson OptionsJson FormatJson ControlSettingsJson ValidationSettingsJson";
            var columnData = JsonSerializer.SerializeToElement(c);
            if (dec01Existing && extensionFields.Split(' ').All(n => columnData.GetProperty(n).ValueKind == JsonValueKind.Null))
            {
                // Preserve absence: do not manufacture an all-null extension for a column without one.
                statements.Add($"IF EXISTS (SELECT 1 FROM dbo.AppColumnProperties WHERE TableId = {c.TableId} AND ColumnId = {c.ColumnId})");
                statements.Add("BEGIN");
                Update(statements, "AppColumnProperties", c, ["TableId", "ColumnId"], extensionFields);
                statements.Add("END;");
            }
            else UpsertProperties(statements, "AppColumnProperties", c, ["TableId", "ColumnId"], extensionFields);
        }
        Update(statements, "AppPages", page, ["PageID"], "PageName PageTitle PageKey ShowInMenu SortOrder IsActive");
        foreach (var tab in tabs)
        {
            Require($"(EXISTS (SELECT 1 FROM dbo.AppTabs WHERE TabID = {tab.TabID}) AND NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN {layoutTable} d ON d.LayoutID = l.LayoutID WHERE l.TabID = {tab.TabID})) OR EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l WHERE l.TabID = {tab.TabID} AND NOT EXISTS (SELECT 1 FROM {layoutTable} d WHERE d.LayoutID = l.LayoutID))", "Tab identity is outside deployment scope.");
            if (replaceStructure) UpsertProperties(statements, "AppTabs", tab, ["TabID"], "TabName TabTitle TabType SortOrder FormID GridID IsVisible IsActive");
            else Update(statements, "AppTabs", tab, ["TabID"], "TabName TabTitle TabType SortOrder FormID GridID IsVisible IsActive");
        }
        foreach (var section in doc.AppSections.OrderBy(s => s.SectionID))
        {
            Require($"(EXISTS (SELECT 1 FROM dbo.AppSections WHERE SectionID = {section.SectionID}) AND NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN {layoutTable} d ON d.LayoutID = l.LayoutID WHERE l.SectionID = {section.SectionID})) OR EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l WHERE l.SectionID = {section.SectionID} AND NOT EXISTS (SELECT 1 FROM {layoutTable} d WHERE d.LayoutID = l.LayoutID))", "Section identity is outside deployment scope.");
            if (replaceStructure) UpsertProperties(statements, "AppSections", section, ["SectionID"], "SectionName SectionTitle SectionType FormID GridID SortOrder IsCollapsible DefaultExpanded IsVisible");
            else Update(statements, "AppSections", section, ["SectionID"], "SectionName SectionTitle SectionType FormID GridID SortOrder IsCollapsible DefaultExpanded IsVisible");
        }
        if (replaceStructure)
        {
            var retainedTabIds = Ids(tabs.Select(t => t.TabID));
            if (tabs.Length == 0) throw new GenerationException("SQL_DEPLOYMENT_SCOPE", "At least one reviewed tab is required.");
            Require($"EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN {layoutTable} d ON d.LayoutID = l.LayoutID WHERE l.TabID NOT IN ({retainedTabIds}) AND (EXISTS (SELECT 1 FROM dbo.AppGrids g WHERE g.OpenTabId = l.TabID) OR EXISTS (SELECT 1 FROM dbo.ToolbarActions a WHERE a.ChildTabId = l.TabID)))", "Cannot remove a tab referenced by a grid or toolbar action.");
            // Replace selected page placements only, after collision and ownership checks.
            // Retain unreferenced definitions and toolbar actions rather than deleting shared configuration.
            statements.Add($"DELETE p FROM dbo.AppLayoutProperties p JOIN {layoutTable} d ON d.LayoutID = p.LayoutID;");
            statements.Add($"WHILE EXISTS (SELECT 1 FROM dbo.AppLayoutMappings l JOIN {layoutTable} d ON d.LayoutID = l.LayoutID) BEGIN DELETE l FROM dbo.AppLayoutMappings l JOIN {layoutTable} d ON d.LayoutID = l.LayoutID WHERE NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings c WHERE c.ParentLayoutID = l.LayoutID); IF @@ROWCOUNT = 0 THROW 51023, N'Cannot replace seeded page layout.', 1; END;");
            foreach (var row in layouts.Values.OrderBy(l => DesignerHierarchyWriter.Depth(l, layouts)).ThenBy(l => l.LayoutID))
                UpsertProperties(statements, "AppLayoutMappings", row, ["LayoutID"], "LayoutType ParentLayoutID PageID TabID SectionID ColumnID PositionIndex RowNo ColumnNo RowSpan ColSpan");
            statements.Add($"DELETE FROM dbo.AppGridColumns WHERE GridId = {model.GridId};");
            statements.AddRange(model.SeedStatements.Where(s => s.StartsWith("INSERT dbo.AppGridColumns ", StringComparison.Ordinal)));
        }
        else
        {
            foreach (var row in layouts.Values.OrderBy(l => l.LayoutID))
            {
                var keys = new[] { "LayoutID", "LayoutType", "ParentLayoutID", "PageID", "TabID", "SectionID", "ColumnID" };
                Require($"NOT EXISTS (SELECT 1 FROM dbo.AppLayoutMappings WHERE {Where(JsonSerializer.SerializeToElement(row), keys)})", "Layout structure differs; structural migration required.");
                Update(statements, "AppLayoutMappings", row, ["LayoutID"], "PositionIndex RowNo ColumnNo RowSpan ColSpan");
            }
            if (doc.AppLayoutProperties.Length == 0)
                Require($"EXISTS (SELECT 1 FROM dbo.AppLayoutProperties p JOIN {layoutTable} d ON d.LayoutID = p.LayoutID)", "Omitted layout properties require a reviewed removal.");
            else
                Require($"EXISTS (SELECT 1 FROM dbo.AppLayoutProperties p JOIN {layoutTable} d ON d.LayoutID = p.LayoutID WHERE p.LayoutID NOT IN ({Ids(doc.AppLayoutProperties.Select(p => p.LayoutID))}))", "Omitted layout properties require a reviewed removal.");
            foreach (var gridColumn in doc.AppGridColumns.OrderBy(c => c.ColumnID))
                Update(statements, "AppGridColumns", gridColumn, ["GridID", "ColumnID"], "ColumnHeader ColumnOrder IsHidden IsLink DisplayType RendererKey ColumnWidth MinWidth Align HeaderAlignment Searchable OptionsJson Pinned ValueKind FormatJson");
        }
        foreach (var p in doc.AppLayoutProperties.OrderBy(p => p.LayoutID))
            UpsertProperties(statements, "AppLayoutProperties", new { p.LayoutID, LayoutSettingsJson = p.Settings.GetRawText() }, ["LayoutID"], "LayoutSettingsJson");
        // Bump rather than downgrade the destination's GridID cache revision.
        statements.Add($"UPDATE dbo.AppGrids SET SchemaVersion = SchemaVersion + 1 WHERE GridId = {model.GridId};");
        statements.Add($"DROP TABLE {layoutTable};");
        return string.Join("\n", statements);
    }

    private static string Literal(JsonElement value) => value.ValueKind switch
    {
        JsonValueKind.Null => "NULL",
        JsonValueKind.String => SqlLiteralSerializer.Text(value.GetString()),
        JsonValueKind.Number when value.TryGetInt32(out var number) => SqlLiteralSerializer.Number(number),
        JsonValueKind.True => "1",
        JsonValueKind.False => "0",
        _ => throw new GenerationException("SQL_DEPLOYMENT_VALUE", "Unsupported metadata value.")
    };

    private static string Where(JsonElement row, IEnumerable<string> keys) => string.Join(" AND ", keys.Select(key =>
        row.GetProperty(key).ValueKind == JsonValueKind.Null ? $"[{key}] IS NULL" : $"[{key}] = {Literal(row.GetProperty(key))}"));

    private static void Update(List<string> statements, string table, object row, string[] keys, string fields)
    {
        var data = JsonSerializer.SerializeToElement(row);
        var names = fields.Split(' ');
        statements.Add($"UPDATE dbo.[{table}] SET {string.Join(", ", names.Select(n => $"[{n}] = {Literal(data.GetProperty(n))}"))} WHERE {Where(data, keys)};");
        statements.Add("IF @@ROWCOUNT <> 1 THROW 51021, N'Metadata identity changed during deployment.', 1;");
    }

    private static void UpsertProperties(List<string> statements, string table, object row, string[] keys, string fields)
    {
        var data = JsonSerializer.SerializeToElement(row);
        var names = fields.Split(' ');
        var all = keys.Concat(names).ToArray();
        statements.Add($"IF EXISTS (SELECT 1 FROM dbo.[{table}] WHERE {Where(data, keys)}) UPDATE dbo.[{table}] SET {string.Join(", ", names.Select(n => $"[{n}] = {Literal(data.GetProperty(n))}"))} WHERE {Where(data, keys)}; ELSE INSERT dbo.[{table}] ({string.Join(", ", all.Select(n => $"[{n}]"))}) VALUES ({string.Join(", ", all.Select(n => Literal(data.GetProperty(n))))});");
    }
}
