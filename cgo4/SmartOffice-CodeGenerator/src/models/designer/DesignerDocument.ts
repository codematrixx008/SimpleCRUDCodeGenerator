import type { DesignerIdentityMap, DesignerLayoutProjection } from './DesignerLayoutContract';

export interface DesignerPage {
  RootLayoutID?: number | null;
  OwningModulePageID?: number | null;
  ComponentName?: string | null;
  AddEditDesignPageID?: number | null;
  Nodes?: DesignerCatalogNode[];
  LayoutType?: string | null;
  DesignPurpose?: string | null;
  PageID: number;
  PageName: string;
  PageTitle: string;
  PageKey: string;
  PrimaryTableID: number | null;
  CrudModuleID?: number | null;
  ShowInMenu: boolean;
  SortOrder: number | null;
  IsActive: boolean;
}

export interface DesignerCatalogNode {
  HostPageID: number;
  LayoutID: number;
  ParentLayoutID: number;
  LayoutType: string;
  PositionIndex: number | null;
  Name: string;
  TabType: string | null;
  SectionType: string | null;
  GridID: number | null;
  GridTableID: number | null;
  HasRelatedGrid: boolean;
  ComponentDesignPageID: number | null;
  AddEditDesignPageID: number | null;
}
export interface DesignerSourceFile { RelativePath: string; Name: string; Ownership: string }
export interface DesignerSourceContent { RelativePath: string; Text: string | null; Exists: boolean; Ownership: string }

export interface DesignerTab {
  TabID: number;
  TabName: string;
  TabTitle: string;
  TabType: string;
  SortOrder: number;
  FormID: number | null;
  GridID: number | null;
  IsVisible: boolean;
  IsActive: boolean;
}

export interface DesignerSection {
  SectionID: number;
  SectionName: string;
  SectionTitle: string;
  SectionType: string;
  FormID: number | null;
  GridID: number | null;
  SortOrder: number;
  IsCollapsible: boolean;
  DefaultExpanded: boolean;
  IsVisible: boolean;
}

export interface DesignerGrid {
  GridID: number;
  TableID: number;
  RowIdColumnId: number;
  OpenTabId: number | null;
  SchemaVersion: number;
  ExecutionMode?: string | null;
  ExecutionRouteKey?: string | null;
}

export interface DesignerGridColumn {
  GridID: number;
  ColumnID: number;
  ColumnHeader: string;
  ColumnOrder: number;
  IsHidden: boolean;
  IsLink: boolean;
  DisplayType: string;
  RendererKey: string | null;
  ColumnWidth: number | null;
  MinWidth: number | null;
  Align: string | null;
  HeaderAlignment: string | null;
  Searchable: boolean;
  OptionsJson: string | null;
  Pinned: string | null;
  ValueKind: string | null;
  FormatJson: string | null;
}

export interface DesignerGridSource {
  SourceID: number;
  GridID: number;
  TableID: number;
  ParentSourceId: number | null;
  RelationId: number | null;
}

export interface DesignerToolbarAction {
  ChildTabId: number;
  SectionId: string;
  ActionId: number;
  ActionOrder: number;
  IsVisible?: boolean;
}

/** All collections form one atomic save request. Positive IDs must belong to a loaded page. */
export interface DesignerDocument extends DesignerLayoutProjection {
  SchemaVersion: 3;
  SaveRequestId?: string;
  DeletedPageIDs?: number[];
  Revisions: Record<string, string>;
  AppPages: DesignerPage[];
  AppTabs: { Tabs: DesignerTab[]; ChildTabs: DesignerTab[] };
  AppSections: DesignerSection[];
  AppColumns: { DbColumns: { ColumnID: number; TableID: number }[] };
  AppGrids: DesignerGrid[];
  AppGridColumns: DesignerGridColumn[];
  AppGridSources: DesignerGridSource[];
  ToolbarActions: DesignerToolbarAction[];
}

export interface DesignerPersistenceState {
  identities: DesignerIdentityMap;
  committed: DesignerDocument;
}

/** A catalog entry is a snapshot of registered metadata, not a new identity. */
export interface DesignerGridCatalogEntry {
  Grid: DesignerGrid;
  Columns: DesignerGridColumn[];
  Sources: DesignerGridSource[];
}

/** Local grid draft shared by PageList and SectionList editors. */
export interface DesignerGridSettings {
  tableId: number;
  gridId?: number;
  columns: DesignerGridColumn[];
  sources: DesignerGridSource[];
  /** Existing external catalog entries are references only, never edited in place. */
  referenceOnly?: boolean;
  openTabId?: number | null;
  schemaVersion?: number;
  rowIdColumnId?: number;
  executionMode?: string | null;
  executionRouteKey?: string | null;
}

/** A relationship may only be reused when it is already registered in SQL metadata. */
export interface DesignerGridRelation {
  ParentTableID: number;
  TableID: number;
  RelationId: number;
}
