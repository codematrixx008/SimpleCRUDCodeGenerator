using System.Globalization;
using System.Text;
using System.Text.Json;
using CodeGenerator.Api.CodeGeneration.Metadata;
using CodeGenerator.Api.Generation.Serializers;
using CodeGenerator.Api.Models.Designer;
using CodeGenerator.Api.Repositories;
using CodeGenerator.Api.Output.Validators;

namespace CodeGenerator.Api.CodeGeneration.Output;

// Review-only portable metadata snapshot. No business DDL/DML, no execution, no allocation.
// Install missing rows; reject divergent existing rows (no implicit update/retirement).
public static class CommittedMetadataSql
{
    public static string PathFor(GenerationMetadata model) =>
        FormattableString.Invariant($"database/Review/GeneratedMetadata/page-{model.PageId}-grid-{model.GridId}.sql");

    public static GeneratedFile Build(AppGenerationSnapshot snapshot, GenerationMetadata model, CancellationToken ct = default)
    {
        ct.ThrowIfCancellationRequested();
        if (model.SectionPlans is { Length: > 0 }) return BuildSectionGraph(snapshot,model,ct);
        return BuildSingle(snapshot,model,ct);
    }

    private static GeneratedFile BuildSingle(AppGenerationSnapshot snapshot, GenerationMetadata model, CancellationToken ct)
    {
        var doc = snapshot.Layout.Document;
        var page = doc.AppPages.Single();
        var grid = doc.AppGrids.Single();
        var tabs = doc.AppTabs.Tabs.Concat(doc.AppTabs.ChildTabs).OrderBy(t => t.TabID).ToArray();
        var sections = doc.AppSections.OrderBy(s => s.SectionID).ToArray();
        var layouts = doc.AppLayoutMappings.ToDictionary(l => l.LayoutID);
        var properties = doc.AppLayoutProperties.OrderBy(p => p.LayoutID).ToArray();
        var columns = snapshot.Layout.Columns.OrderBy(c => c.ColumnId).ToArray();
        var gridColumns = doc.AppGridColumns.OrderBy(c => c.ColumnID).ToArray();
        var source = doc.AppGridSources.Single();
        if (page.PageID != model.PageId || page.PrimaryTableID != model.TableId || grid.GridID != model.GridId ||
            grid.TableID != model.TableId || grid.RowIdColumnId != model.PrimaryKeyColumnId ||
            grid.OpenTabId != model.DetailTabId || grid.ExecutionMode != "Standard" || grid.ExecutionRouteKey is not null ||
            !(grid.GridID is >= 1010 and <= 1015 or >= 1042 and <= 1999) || grid.SchemaVersion <= 0 ||
            source.GridID != grid.GridID || source.TableID != grid.TableID || source.ParentSourceId is not null || source.RelationId is not null ||
            source.SourceID <= 0 || columns.Length == 0 || gridColumns.Length == 0 || layouts.Count == 0 ||
            columns.Any(c => c.TableId != model.TableId || c.ColumnId <= 0) ||
            columns.Select(c => c.ColumnId).Distinct().Count() != columns.Length ||
            gridColumns.Any(c => c.GridID != grid.GridID || !columns.Any(x => x.ColumnId == c.ColumnID)) ||
            gridColumns.Select(c => c.ColumnID).Distinct().Count() != gridColumns.Length ||
            layouts.Values.Count(l => l.PageID == page.PageID && l.ParentLayoutID is null && l.LayoutType == "Page") != 1 ||
            layouts.Values.Any(l => l.LayoutID <= 0 || l.ParentLayoutID is null && l.LayoutType != "Page" ||
                l.PageID is int p && p != page.PageID || l.TabID is int t && !tabs.Any(x => x.TabID == t) ||
                l.SectionID is int s && !sections.Any(x => x.SectionID == s) ||
                l.ColumnID is int c && !columns.Any(x => x.ColumnId == c)) ||
            tabs.Any(t => t.TabID <= 0 || t.GridID is int g && g != grid.GridID || !layouts.Values.Any(l => l.TabID == t.TabID)) ||
            sections.Any(s => s.SectionID <= 0 || s.GridID is not null || s.SectionType != "Form" || !layouts.Values.Any(l => l.SectionID == s.SectionID)) ||
            properties.Select(p => p.LayoutID).Distinct().Count() != properties.Length || properties.Any(p => !layouts.ContainsKey(p.LayoutID) || p.Settings.ValueKind != JsonValueKind.Object) ||
            doc.ToolbarActions.Any(a => !doc.AppTabs.ChildTabs.Any(t => t.TabID == a.ChildTabId) ||
                a.ActionId <= 0 || a.ActionOrder < 0 || a.SectionId.Length != 0 && !sections.Any(s => s.SectionName == a.SectionId)))
            throw new InvalidOperationException("SQL metadata export supports a committed single-page, single Standard List grid and regular Form sections only.");
        DesignerLayout[] orderedLayouts;
        try { orderedLayouts = layouts.Values.OrderBy(l => DesignerHierarchyWriter.Depth(l, layouts)).ThenBy(l => l.LayoutID).ToArray(); }
        catch (MetadataValidationException ex) { throw new InvalidOperationException("Invalid committed layout ancestry.", ex); }
        if (orderedLayouts.Count(l => l.ParentLayoutID is null) != 1) throw new InvalidOperationException("Invalid layout roots.");
        return Emit([new LinkedDesignSnapshot(model.PageId,snapshot.Layout,snapshot.Table)],model,false,ct);
    }

    // Export the exact committed graph, including the selected host, owner, reusable Component and Popup.
    // The ordinary single-page validation above is unchanged. Cross-design grids must match exactly.
    private static GeneratedFile BuildSectionGraph(AppGenerationSnapshot snapshot, GenerationMetadata model, CancellationToken ct)
    {
        var documents=(snapshot.LinkedDesigns ?? []).Append(new LinkedDesignSnapshot(model.PageId,snapshot.Layout,snapshot.Table)).OrderBy(d=>d.PageId).ToArray();
        var tables=documents.GroupBy(d=>d.Table.TableId).ToDictionary(g=>g.Key,g=>g.First());
        var grids=new Dictionary<int,string>();
        foreach(var item in documents)
        {
            ct.ThrowIfCancellationRequested();
            var doc=item.Layout.Document;
            var page=doc.AppPages.Single();
            var layouts=doc.AppLayoutMappings.ToDictionary(l=>l.LayoutID);
            var tabs=doc.AppTabs.Tabs.Concat(doc.AppTabs.ChildTabs).ToArray();
            var sections=doc.AppSections;
            var properties=doc.AppLayoutProperties;
            var columns=item.Layout.Columns;
            if(page.PageID!=item.PageId || page.PrimaryTableID!=item.Table.TableId || doc.SchemaVersion!=3 || !page.IsActive ||
                layouts.Values.Count(l=>l.PageID==page.PageID && l.ParentLayoutID is null && l.LayoutType is "Page" or "Component" or "Popup")!=1 ||
                layouts.Values.Count(l=>l.ParentLayoutID is null)!=1 || layouts.Values.Any(l=>l.LayoutID<=0 || l.PageID is int p && p!=page.PageID ||
                    l.TabID is int t && !tabs.Any(x=>x.TabID==t) || l.SectionID is int s && !sections.Any(x=>x.SectionID==s) || l.ColumnID is int c && !columns.Any(x=>x.ColumnId==c)) ||
                columns.Length==0 || columns.Any(c=>c.TableId!=item.Table.TableId || c.ColumnId<=0) || columns.Select(c=>c.ColumnId).Distinct().Count()!=columns.Length ||
                tabs.Any(t=>t.TabID<=0 || !layouts.Values.Any(l=>l.TabID==t.TabID) || t.GridID is int g && !doc.AppGrids.Any(x=>x.GridID==g)) ||
                sections.Any(s=>s.SectionID<=0 || !layouts.Values.Any(l=>l.SectionID==s.SectionID) || s.SectionType is not ("Grid" or "Form") ||
                    s.SectionType=="Form" && s.GridID is not null || s.SectionType=="Grid" && (s.GridID is not int g || !doc.AppGrids.Any(x=>x.GridID==g))) ||
                properties.Select(p=>p.LayoutID).Distinct().Count()!=properties.Length || properties.Any(p=>!layouts.ContainsKey(p.LayoutID) || p.Settings.ValueKind!=JsonValueKind.Object) ||
                doc.ToolbarActions.Any(a=>!doc.AppTabs.ChildTabs.Any(t=>t.TabID==a.ChildTabId) || a.ActionId<=0 || a.ActionOrder<0 || a.SectionId.Length!=0 && !sections.Any(s=>s.SectionName==a.SectionId)))
                throw new InvalidOperationException("Invalid committed SectionList metadata graph.");
            foreach(var layout in layouts.Values) _=DesignerHierarchyWriter.Depth(layout,layouts);
            if(SectionGridMetadata.DesignReferences(doc).Any(id=>!documents.Any(d=>d.PageId==id))) throw new InvalidOperationException("Missing linked metadata export dependency.");
            foreach(var grid in doc.AppGrids)
            {
                var sources=doc.AppGridSources.Where(s=>s.GridID==grid.GridID).ToArray();
                var gridColumns=doc.AppGridColumns.Where(c=>c.GridID==grid.GridID).OrderBy(c=>c.ColumnID).ToArray();
                // Specialized handlers are pre-existing runtime contracts, never created by SQL01.
                // Only the declared section grid or a declared owning design may reference one.
                var existingSpecialized = grid.ExecutionMode == "Specialized" && !string.IsNullOrWhiteSpace(grid.ExecutionRouteKey) &&
                    (model.SectionPlans ?? []).Any(p => p.Definition.ContextBindings is {Length:>0} &&
                        (p.Definition.GridId == grid.GridID && p.Definition.TableId == grid.TableID ||
                         p.Definition.Dependencies is {Length:>0} && p.Definition.OwningModulePageId == item.PageId && p.Definition.TableId == grid.TableID));
                if(!tables.TryGetValue(grid.TableID,out var owner) || grid.RowIdColumnId!=owner.Table.PrimaryKeyColumnId ||
                    !existingSpecialized && (!owner.Table.IsStandardGridSource || grid.ExecutionMode!="Standard" || grid.ExecutionRouteKey is not null || !(grid.GridID is >=1010 and <=1015 or >=1042 and <=1999)) || grid.SchemaVersion<=0 ||
                    sources.Length!=1 || sources[0].SourceID<=0 || sources[0].TableID!=grid.TableID || sources[0].ParentSourceId is not null || sources[0].RelationId is not null ||
                    gridColumns.Length==0 || gridColumns.Select(c=>c.ColumnID).Distinct().Count()!=gridColumns.Length || gridColumns.Any(c=>!owner.Layout.Columns.Any(x=>x.ColumnId==c.ColumnID)))
                    throw new InvalidOperationException("Portable related grid export requires validated Standard or declared existing specialized root sources.");
                var signature=JsonSerializer.Serialize(new {grid,sources,gridColumns});
                if(grids.TryGetValue(grid.GridID,out var existing) && signature!=existing) throw new InvalidOperationException("Conflicting shared grid export metadata.");
                grids[grid.GridID]=signature;
            }
        }
        return Emit(documents,model,true,ct);
    }

    private static GeneratedFile Emit(LinkedDesignSnapshot[] documents, GenerationMetadata model, bool relatedGraph, CancellationToken ct)
    {
        var b = new StringBuilder();
        b.AppendLine("-- REVIEW ONLY: committed Designer metadata for a separate prepared database.")
         .AppendLine("-- Existing AppTables/AppColumns/AppColumnProperties must match; install approved metadata extensions first.")
         .AppendLine("-- Insert missing rows only. Divergent existing rows or extra scoped rows abort; no automatic reconciliation.")
         .AppendLine("-- Specialized grid registrations must already exist and match; no specialized runtime registration is inserted.")
         .AppendLine("-- No business DDL/DML, no user preference changes, no procedure generation; not part of Combined_Setup.sql.")
         .AppendLine("-- Confirm destination database, take a backup, then execute manually if approved.")
         .AppendLine("SET NOCOUNT ON;").AppendLine("SET XACT_ABORT ON;")
         .AppendLine("IF @@TRANCOUNT <> 0 THROW 51040, N'Run outside an existing transaction.', 1;")
         .AppendLine("IF DB_ID() <= 4 THROW 51040, N'Select a user database.', 1;")
         .AppendLine("BEGIN TRY").AppendLine("    BEGIN TRANSACTION;")
         .AppendLine("    DECLARE @MetadataLockResult int;")
         .AppendLine("    EXEC @MetadataLockResult = sys.sp_getapplock @Resource=N'PTSOfficeEmployee.ApplicationMetadata', @LockMode=N'Exclusive', @LockOwner=N'Transaction', @LockTimeout=10000;")
         .AppendLine("    IF @MetadataLockResult < 0 THROW 51040, N'Application metadata lock unavailable.', 1;");
        void Guard(string predicate, string message) => b.Append("    IF ").Append(predicate).Append(" THROW 51041, ").Append(SqlLiteralSerializer.Text(message)).AppendLine(", 1;");
        string Ids(IEnumerable<int> ids) => string.Join(", ", ids.Distinct().Order().Select(x => x.ToString(CultureInfo.InvariantCulture)));
        string Select(string table, string where) => $"SELECT 1 FROM dbo.[{table}] WITH (UPDLOCK, HOLDLOCK) WHERE {where}";
        string Outside(string field, IEnumerable<int> ids) { var list = Ids(ids); return list.Length == 0 ? "1=1" : $"[{field}] NOT IN ({list})"; }
        // Serialize only explicit whitelisted fields. String comparison is byte-exact after Unicode conversion.
        string Literal(JsonElement value) => value.ValueKind switch {
            JsonValueKind.Null => "NULL", JsonValueKind.String => SqlLiteralSerializer.Text(value.GetString()),
            JsonValueKind.Number when value.TryGetInt32(out var n) => SqlLiteralSerializer.Number(n),
            JsonValueKind.True => "1", JsonValueKind.False => "0", _ => throw new InvalidOperationException("Unsupported metadata literal.")
        };
        string Match(JsonElement data, IEnumerable<string> fields) => string.Join(" AND ", fields.Select(name => {
            var value = data.GetProperty(name); var sql = Literal(value);
            return value.ValueKind == JsonValueKind.Null ? $"[{name}] IS NULL" : value.ValueKind == JsonValueKind.String
                ? $"CONVERT(varbinary(max), CONVERT(nvarchar(max), [{name}])) = CONVERT(varbinary(max), CONVERT(nvarchar(max), {sql}))"
                : $"[{name}] = {sql}";
        }));
        string[] Names(string text) => text.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        void RequireRow(string table, object row, string fields) => Guard("NOT EXISTS (" + Select(table, Match(JsonSerializer.SerializeToElement(row), Names(fields))) + ")", $"Required registered {table} metadata differs or is missing.");
        void InsertOrVerify(string table, object row, string keys, string fields, string? insertOnly = null)
        {
            var data = JsonSerializer.SerializeToElement(row);
            var keyNames = Names(keys); var all = keyNames.Concat(Names(fields)).ToArray();
            var insertNames = all.Concat(Names(insertOnly ?? "")).ToArray();
            var key = Match(data, keyNames);
            b.Append("    IF EXISTS (").Append(Select(table, key)).AppendLine(")").AppendLine("    BEGIN");
            Guard("NOT EXISTS (" + Select(table, Match(data, all)) + ")", $"Conflicting existing {table} row; review migration explicitly.");
            b.AppendLine("    END").AppendLine("    ELSE").AppendLine("    BEGIN");
            b.Append("        INSERT dbo.[").Append(table).Append("] (").Append(string.Join(", ", insertNames.Select(n => $"[{n}]"))).Append(") VALUES (").Append(string.Join(", ", insertNames.Select(n => Literal(data.GetProperty(n))))).AppendLine(");");
            b.AppendLine("    END;");
        }
        foreach(var item in documents)
        {
        ct.ThrowIfCancellationRequested();
        var doc=item.Layout.Document;
        var page=doc.AppPages.Single();
        var tabs=doc.AppTabs.Tabs.Concat(doc.AppTabs.ChildTabs).OrderBy(t=>t.TabID).ToArray();
        var sections=doc.AppSections.OrderBy(s=>s.SectionID).ToArray();
        var layouts=doc.AppLayoutMappings.ToDictionary(l=>l.LayoutID);
        var properties=doc.AppLayoutProperties.OrderBy(p=>p.LayoutID).ToArray();
        var columns=item.Layout.Columns.OrderBy(c=>c.ColumnId).ToArray();
        var orderedLayouts=layouts.Values.OrderBy(l=>DesignerHierarchyWriter.Depth(l,layouts)).ThenBy(l=>l.LayoutID).ToArray();
        RequireRow("AppTables", item.Table, "TableId TableName PrimaryKeyColumnId TableLabel SoftDeleteColumnName IsStandardGridSource");
        Guard("EXISTS (" + Select("AppColumns", $"[TableId]={item.Table.TableId} AND " + Outside("ColumnId", columns.Select(c => c.ColumnId))) + ")", "Destination registered column inventory differs.");
        const string baseFields = "TableId ColumnId ColumnName DataType FieldName ColumnHeader LabelKey ControlType ValueKind IsRequired Length Precision IsReadOnly IsHidden IncludedInForm SourceKey ChoiceGroupId ChoiceValueMode ActionKey SqlDataType SqlIsNullable SqlIsIdentity SqlDefaultExpression SqlIsComputed SqlComputedExpression SqlIsRowVersion SqlScale";
        const string extensionFields = "ValueAdapterKey Placeholder PlaceholderKey HelpText HelpTextKey Min Max Step IsDisabled Clearable Searchable Creatable OptionLoadingMode OptionSearchMode OptionColumnsJson OptionDependsOnJson OptionsJson FormatJson ControlSettingsJson ValidationSettingsJson";
        foreach (var c in columns)
        {
            RequireRow("AppColumns", c, baseFields);
            var data = JsonSerializer.SerializeToElement(c);
            var key = Match(data, Names("TableId ColumnId"));
            var ext = Names(extensionFields);
            var predicate = "NOT EXISTS (" + Select("AppColumnProperties", key + " AND " + Match(data, ext)) + ")";
            if (ext.All(n => data.GetProperty(n).ValueKind == JsonValueKind.Null)) predicate += " AND EXISTS (" + Select("AppColumnProperties", key) + ")";
            Guard(predicate, "Registered AppColumnProperties differ.");
        }
        var layoutIds = layouts.Keys.ToArray(); var tabIds = tabs.Select(t => t.TabID).ToArray(); var sectionIds = sections.Select(s => s.SectionID).ToArray();
        Guard("EXISTS (" + Select("AppLayoutMappings", $"([PageID]={page.PageID} OR [ParentLayoutID] IN ({Ids(layoutIds)}) " + (tabIds.Length == 0 ? "" : $" OR [TabID] IN ({Ids(tabIds)})") + (sectionIds.Length == 0 ? "" : $" OR [SectionID] IN ({Ids(sectionIds)})") + ") AND " + Outside("LayoutID", layoutIds)) + ")", "Existing page/layout identity belongs to a different or larger structure.");
        Guard("EXISTS (" + Select("AppLayoutProperties", $"[LayoutID] IN ({Ids(layoutIds)}) AND " + Outside("LayoutID", properties.Select(p => p.LayoutID))) + ")", "Destination has additional layout settings.");
        InsertOrVerify("AppPages", page, "PageID", "PageName PageTitle PageKey PrimaryTableID ShowInMenu SortOrder IsActive");
        foreach(var grid in doc.AppGrids.OrderBy(g=>g.GridID))
        {
        var gridColumns=doc.AppGridColumns.Where(c=>c.GridID==grid.GridID).OrderBy(c=>c.ColumnID).ToArray();
        var source=doc.AppGridSources.Single(x=>x.GridID==grid.GridID);
        // Shared related grids may be referenced by other independent placements; verify exact grid rows, not exclusivity.
        if (!relatedGraph) Guard("EXISTS (" + Select("AppTabs", $"[GridID]={grid.GridID} AND " + Outside("TabID", tabIds)) + ") OR EXISTS (" + Select("AppSections", $"[GridID]={grid.GridID}") + ")", "Grid is referenced outside the exported page.");
        Guard("EXISTS (" + Select("AppGridSources", $"[GridID]={grid.GridID} AND [SourceID]<>{source.SourceID}") + ")", "Destination grid has different sources.");
        Guard("EXISTS (" + Select("AppGridColumns", $"[GridID]={grid.GridID} AND " + Outside("ColumnID", gridColumns.Select(c => c.ColumnID))) + ")", "Destination grid contains additional columns; removal requires review.");

        // An existing grid must already have its complete saved source/column set. Never change
        // its effective schema behind the cache revision. A separate reviewed migration is needed.
        Guard("EXISTS (" + Select("AppGrids", $"[GridID]={grid.GridID}") + ") AND (NOT EXISTS (" + Select("AppGridSources", $"[GridID]={grid.GridID} AND [SourceID]={source.SourceID}") + ") OR (SELECT COUNT(*) FROM dbo.[AppGridColumns] WITH (UPDLOCK, HOLDLOCK) WHERE [GridID]=" + grid.GridID + ")<>" + gridColumns.Length + ")", "Existing grid metadata is incomplete; review migration and SchemaVersion.");

        // Existing grid revision is never copied backwards or bumped on an exact-match replay.
        if (grid.ExecutionMode == "Specialized")
        {
            RequireRow("AppGrids",grid,"GridID TableID RowIdColumnId OpenTabId ExecutionMode ExecutionRouteKey");
            RequireRow("AppGridSources",source,"SourceID GridID TableID ParentSourceId RelationId");
            foreach(var c in gridColumns) RequireRow("AppGridColumns",c,"GridID ColumnID ColumnHeader ColumnOrder IsHidden IsLink DisplayType RendererKey ColumnWidth MinWidth Align HeaderAlignment Searchable OptionsJson Pinned ValueKind FormatJson");
            continue;
        }
        InsertOrVerify("AppGrids", grid, "GridID", "TableID RowIdColumnId OpenTabId ExecutionMode ExecutionRouteKey", "SchemaVersion");
        InsertOrVerify("AppGridSources", source, "SourceID", "GridID TableID ParentSourceId RelationId");
        foreach (var c in gridColumns) InsertOrVerify("AppGridColumns", c, "GridID ColumnID", "ColumnHeader ColumnOrder IsHidden IsLink DisplayType RendererKey ColumnWidth MinWidth Align HeaderAlignment Searchable OptionsJson Pinned ValueKind FormatJson");
        }
        foreach (var t in tabs) InsertOrVerify("AppTabs", t, "TabID", "TabName TabTitle TabType SortOrder FormID GridID IsVisible IsActive");
        foreach (var s in sections) InsertOrVerify("AppSections", s, "SectionID", "SectionName SectionTitle SectionType FormID GridID SortOrder IsCollapsible DefaultExpanded IsVisible");
        foreach (var l in orderedLayouts) InsertOrVerify("AppLayoutMappings", l, "LayoutID", "LayoutType ParentLayoutID PageID TabID SectionID ColumnID PositionIndex RowNo ColumnNo RowSpan ColSpan");
        foreach (var p in properties) InsertOrVerify("AppLayoutProperties", new { p.LayoutID, LayoutSettingsJson = p.Settings.GetRawText() }, "LayoutID", "LayoutSettingsJson");
        // Identity column ToolbarActionId belongs to the destination, not the Designer contract.
        var actions = doc.ToolbarActions.OrderBy(a => a.ChildTabId).ThenBy(a => a.SectionId, StringComparer.Ordinal).ThenBy(a => a.ActionId).ToArray();
        var actionMatch = actions.Length == 0 ? "1=0" : string.Join(" OR ", actions.Select(a => "(" + Match(JsonSerializer.SerializeToElement(a), Names("ChildTabId SectionId ActionId")) + ")"));
        if (tabIds.Length > 0) Guard("EXISTS (" + Select("ToolbarActions", $"[ChildTabId] IN ({Ids(tabIds)}) AND NOT ({actionMatch})") + ")", "Destination has extra toolbar registrations; review separately.");
        foreach (var a in actions) InsertOrVerify("ToolbarActions", a, "ChildTabId SectionId ActionId", "ActionOrder IsVisible");
        }
        b.AppendLine("    COMMIT TRANSACTION;").AppendLine("END TRY").AppendLine("BEGIN CATCH").AppendLine("    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;").AppendLine("    THROW;").AppendLine("END CATCH;");
        var path = PathFor(model);
        var content = b.ToString().Replace("\r\n", "\n", StringComparison.Ordinal);
        // Existing SQL Server 2019 ScriptDom review validator; no execution or SQLCMD preprocessing.
        SqlReviewSourceValidator.Validate(path, content, ct);
        return new("SQL01", path, content);
    }
}
