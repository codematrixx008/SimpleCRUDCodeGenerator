using System.Text.Json;

namespace CodeGenerator.Api.Models.Designer;

public sealed record DesignerPage(int PageID, string PageName, string PageTitle, string PageKey,
    int? PrimaryTableID, bool ShowInMenu, int? SortOrder, bool IsActive)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public int? CrudModuleID { get; init; }
}

public sealed record DesignerCatalogEntry(int PageID, string PageName, string PageTitle, string PageKey,
    int? PrimaryTableID, bool ShowInMenu, int? SortOrder, bool IsActive, int? RootLayoutID,
    string? LayoutType, string? DesignPurpose, int? OwningModulePageID = null,
    string? ComponentName = null, int? AddEditDesignPageID = null)
{
    [System.Text.Json.Serialization.JsonIgnore(Condition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull)]
    public int? CrudModuleID { get; init; }
    public DesignerCatalogNode[] Nodes { get; init; } = [];
}

// Read-only catalog projection; never part of DesignerDocument or Final Save.
public sealed record DesignerCatalogNode(int HostPageID, int LayoutID, int ParentLayoutID,
    string LayoutType, int? PositionIndex, string Name, string? TabType, string? SectionType,
    int? GridID, int? GridTableID, bool HasRelatedGrid, int? ComponentDesignPageID, int? AddEditDesignPageID);
public sealed record DesignerSourceFile(string RelativePath, string Name, string Ownership);
public sealed record DesignerSourceContent(string RelativePath, string? Text, bool Exists, string Ownership);

public sealed record DesignerTab(int TabID, string TabName, string TabTitle, string TabType,
    int SortOrder, int? FormID, int? GridID, bool IsVisible, bool IsActive);

public sealed record DesignerSection(int SectionID, string SectionName, string SectionTitle,
    string SectionType, int? FormID, int? GridID, int SortOrder, bool IsCollapsible,
    bool DefaultExpanded, bool IsVisible);

public sealed record DesignerLayout(int LayoutID, string LayoutType, int? ParentLayoutID,
    int? PageID, int? TabID, int? SectionID, int? ColumnID, int? PositionIndex,
    int? RowNo, int? ColumnNo, int? RowSpan, int? ColSpan, string ClientKey = "");

public sealed record DesignerLayoutProperty(int LayoutID, JsonElement Settings);
public sealed record DesignerLayoutPropertyRow(int LayoutID, string LayoutSettingsJson);
public sealed record DesignerColumn(int ColumnID, int TableID);
public sealed record DesignerGrid(int GridID, int TableID, int RowIdColumnId, int? OpenTabId, int SchemaVersion,
    string? ExecutionMode = null, string? ExecutionRouteKey = null);
public sealed record DesignerGridColumn(int GridID, int ColumnID, string ColumnHeader, int ColumnOrder,
    bool IsHidden, bool IsLink, string DisplayType, string? RendererKey, int? ColumnWidth,
    int? MinWidth, string? Align, string? HeaderAlignment, bool Searchable, string? OptionsJson,
    string? Pinned, string? ValueKind, string? FormatJson);
public sealed record DesignerGridSource(int SourceID, int GridID, int TableID, int? ParentSourceId, int? RelationId);
public sealed record DesignerToolbarAction(int ChildTabId, string SectionId, int ActionId, int ActionOrder, bool IsVisible = true);
public sealed record DesignerTabSets(DesignerTab[] Tabs, DesignerTab[] ChildTabs);
public sealed record DesignerColumnSets(DesignerColumn[] DbColumns);

public sealed record DesignerDocument(
    int SchemaVersion,
    Dictionary<string, string> Revisions,
    DesignerPage[] AppPages,
    DesignerTabSets AppTabs,
    DesignerSection[] AppSections,
    DesignerColumnSets AppColumns,
    DesignerLayout[] AppLayoutMappings,
    DesignerLayoutProperty[] AppLayoutProperties,
    DesignerGrid[] AppGrids,
    DesignerGridColumn[] AppGridColumns,
    DesignerGridSource[] AppGridSources,
    DesignerToolbarAction[] ToolbarActions)
{
    public int[] DeletedPageIDs { get; init; } = [];
    public Guid? SaveRequestId { get; init; }
}

public sealed record DesignerGridCatalogEntry(DesignerGrid Grid, DesignerGridColumn[] Columns, DesignerGridSource[] Sources);

public sealed record DesignerEntityType(int EntityTypeId, string EntityTypeCode, string EntityTypeName);

public sealed record DesignerGridRelation(int ParentTableID, int TableID, int RelationId);
