import type { AppTable as DatabaseTable } from '../models/AppTable';
import type { AppColumn as DatabaseColumn } from '../models/AppColumn';

/* =========================================================================
   Core domain types for the nested UI schema document.

   Page → Tab → Child tab → Section → Control
   Everything the designer renders is described by these types.
   ========================================================================= */

export const NODE_KINDS = ['Page', 'Tab', 'Child', 'Section', 'Control'] as const;

/** Node kinds used inside the designer / document tree. */
export type NodeKind = (typeof NODE_KINDS)[number];

/** ControlType values used by the backend FinalUISchema export. */
export type ExportControlType = 'Page' | 'Tab' | 'ChildTab' | 'Section' | 'Control';

/** Child tab flavours. */
export type ChildTabType = 'List' | 'Detail';

/** One button in the top-right menu of a child tab. */
export interface TopMenuButton {
  /** Stable key: `action-<ActionId>` for standard actions, `custom-…` otherwise. */
  id: string;
  label: string;
  icon: string;
  visible: boolean;
  /** Standard backend action id, when this button maps to one. */
  actionId?: number;
  /** True for buttons the user added from the inspector. */
  custom?: boolean;
}

/** Section flavours: list sections and detail sections. */
export type SectionType = 'List' | 'Detail';

/* ----------------------------- document nodes ---------------------------- */

export interface ControlNode {
  id: string;
  type: 'Control';
  /** Numeric id of the schema column this control came from, when any. */
  schemaId?: number | null;
  columnId?: number;
  tableId?: number;
  name: string;
  label: string;
  table: string;
  field: string;
  dataType: string;
  index: number;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  locked: boolean;
}

export interface SectionNode {
  relatedGrid?: import('../model/sectionGridBinding').SectionGridDraft;
  id: string;
  type: 'Section';
  /** Numeric id of the schema section this came from, when any. */
  schemaId?: number | null;
  name: string;
  sectionType?: SectionType;
  schemaKey: string | null;
  index: number;
  row: number;
  col: number;
  rowSpan: number;
  colSpan: number;
  /** Column count of the section's inner control grid (defaults to 8). */
  columns?: number;
  /** Keep the section height fitted to its controls until the user resizes it. */
  autoHeight?: boolean;
  locked: boolean;
  controls: ControlNode[];
  /** Runtime presentation flags, separate from layout locking. */
  visible?: boolean;
  isCollapsible?: boolean;
  defaultExpanded?: boolean;
  menuButtons?: TopMenuButton[];
  gridSettings?: import('../models/designer/DesignerDocument').DesignerGridSettings;
}

export interface ChildNode {
  id: string;
  type: 'Child';
  /** Numeric id of the schema child tab this came from, when any. */
  schemaId?: number | null;
  name: string;
  tabId: string;
  childTabType?: ChildTabType;
  schemaKey: string | null;
  index: number;
  visible: boolean;
  locked: boolean;
  sections: SectionNode[];
  /** Top-right buttons for this child tab; missing means type defaults. */
  menuButtons?: TopMenuButton[];
  /** Whether the top menu bar is rendered for this child tab. */
  showMenuBar?: boolean;
  pageList?: PageListSettings;
  gridSettings?: import('../models/designer/DesignerDocument').DesignerGridSettings;
}

export interface TabNode {
  tableId?: number;
  id: string;
  type: 'Tab';
  /** Numeric id of the schema tab this came from, when any. */
  schemaId?: number | null;
  name: string;
  schemaKey: string | null;
  index: number;
  visible: boolean;
  locked: boolean;
  children: ChildNode[];
}

export type RootKind = 'Page' | 'Popup' | 'Component' | 'Drawer';
export type DesignPurpose = 'Main' | 'AddEdit' | 'Search' | 'Lookup' | 'Preview' | 'Custom';
export interface PresentationSettings {
  Width?: number;
  Height?: number | 'Auto';
  Position?: 'Center' | 'Right';
  ShowHeader?: boolean;
  ShowFooter?: boolean;
  ShowCloseButton?: boolean;
  CloseOnEscape?: boolean;
  CloseOnOutsideClick?: boolean;
}

export interface RootExtensions {
  sectionComponent?: import('../model/sectionComponentIdentity').SectionComponentDraft;
  rootKind?: RootKind | null;
  primaryTableId?: number | null;
  crudModuleId?: number | null;
  purpose?: DesignPurpose;
  sections?: SectionNode[];
  presentation?: PresentationSettings;
}

export interface PageNode extends RootExtensions {
  id: string;
  type: 'Page';
  name: string;
  tabs: TabNode[];
  pageTitle?: string;
  showInMenu?: boolean;
  /** True once a TabControl has been added to this page. */
  tabControl?: boolean;
  layoutUnits?: 8 | 12;
  /** Legacy flat hierarchy is a proposed conversion until explicitly saved. */
  legacyConversion?: boolean;
  /* Pages have no position/lock in the model; these optional fields keep the
     node union easy to handle in generic tree helpers. */
  index?: number;
  locked?: boolean;
}

/** Any node in the document tree. */
export type AnyNode = PageNode | TabNode | ChildNode | SectionNode | ControlNode;

/** Nodes placed on the canvas (8-column) or a section's own column grid. */
export type LayoutNode = SectionNode | ControlNode;

/** Fields that can be patched on a node by the editing UI. */
export interface NodePatch extends RootExtensions {
  relatedGrid?: import('../model/sectionGridBinding').SectionGridDraft;
  columnId?: number;
  tableId?: number;
  schemaId?: number | null;
  name?: string;
  pageTitle?: string;
  showInMenu?: boolean;
  isCollapsible?: boolean;
  defaultExpanded?: boolean;
  visible?: boolean;
  locked?: boolean;
  index?: number;
  row?: number;
  col?: number;
  rowSpan?: number;
  colSpan?: number;
  columns?: number;
  autoHeight?: boolean;
  tabId?: string;
  schemaKey?: string | null;
  label?: string;
  table?: string;
  field?: string;
  dataType?: string;
  childTabType?: ChildTabType;
  sectionType?: SectionType;
  menuButtons?: TopMenuButton[];
  showMenuBar?: boolean;
  tabControl?: boolean;
  tabs?: TabNode[];
  children?: ChildNode[];
  sections?: SectionNode[];
  controls?: ControlNode[];
  pageList?: PageListSettings;
  gridSettings?: import('../models/designer/DesignerDocument').DesignerGridSettings;
}

/** Result of looking a node up by id. Parent levels are present when relevant. */
export interface LocateEntry {
  kind: NodeKind;
  page: PageNode;
  tab?: TabNode;
  child?: ChildNode;
  section?: SectionNode;
  control?: ControlNode;
  node: AnyNode;
}

/* -------------------------------- schemas -------------------------------- */

export interface TabSchemaChild {
  /** Numeric backend id (Child range, 2000+); `key` stays the lookup key. */
  id: number;
  key: string;
  name: string;
}

export interface TabSchemaTab {
  /** Numeric backend id (Tab range, 1000+); `key` stays the lookup key. */
  id: number;
  key: string;
  name: string;
  children: TabSchemaChild[];
}

export interface TabSchema {
  tabs: TabSchemaTab[];
}

export interface SectionSchemaItem {
  /** Numeric backend id (Section range, 3000+). */
  id: number;
  key: string;
  name: string;
}

export interface SectionSchema {
  sections: SectionSchemaItem[];
}

export interface TableColumn {
  metadata?: DatabaseColumn;
  /** Original database ColumnId. */
  id: number;
  key: string;
  name: string;
  label: string;
  type: string;
}

export interface TableSchemaItem {
  metadata?: DatabaseTable;
  /** Original database TableId. */
  id: number;
  key: string;
  name: string;
  columns: TableColumn[];
}

export interface PageListSettings {
  gridId?: number;
  newGrid?: boolean;
  tableId?: number;
  manual?: boolean;
  schema?: TableSchemaItem;
  order?: string[];
  hidden?: string[];
}

export interface TableSchema {
  tables: TableSchemaItem[];
}

export interface Schemas {
  tabs: TabSchema;
  sections: SectionSchema;
  tables: TableSchema;
}

/* ------------------------------- document -------------------------------- */

export interface DocMeta {
  title: string;
  draftSavedAt: string | null;
}

export interface Doc {
  pendingPageDeletes?: number[];
  persistence?: import('../models/designer/DesignerDocument').DesignerPersistenceState;
  version: number;
  pages: PageNode[];
  schemas: Schemas;
  meta: DocMeta;
}

/* --------------------------------- stats --------------------------------- */

export interface PageStats {
  tabs: number;
  children: number;
  sections: number;
  controls: number;
}

export interface DocStats {
  pages: number;
  tabs: number;
  children: number;
  sections: number;
  controls: number;
}

/* ----------------------------- final UI schema --------------------------- */

/** Exact column order expected by the backend. */
export const FINAL_COLUMNS = [
  'PKID',
  'CreatedOn',
  'ModifiedOn',
  'IsDeleted',
  'ControlType',
  'PageID',
  'TabID',
  'ChildTabID',
  'SectionID',
  'ControlID',
  'ColumnID',
  'PositionIndex',
  'RowNo',
  'ColumnNo',
  'RowSpan',
  'ColSpan',
] as const;

export type FinalColumn = (typeof FINAL_COLUMNS)[number];

export interface FinalUISchemaRow {
  PKID: null;
  CreatedOn: null;
  ModifiedOn: null;
  IsDeleted: boolean;
  ControlType: ExportControlType;
  PageID: number | null;
  TabID: number | null;
  ChildTabID: number | null;
  SectionID: number | null;
  ControlID: number | null;
  ColumnID?: number | null;
  PositionIndex: number | null;
  RowNo: number | null;
  ColumnNo: number | null;
  RowSpan: number | null;
  ColSpan: number | null;
}

export interface AppPage {
  PageID: number;
  PageName: string;
}

export interface AppTab {
  TabID: number;
  PageID: number;
  TabName: string;
  TabIndex: number;
}

export interface AppChildTab {
  ChildTabID: number;
  TabID: number;
  ChildTabName: string;
  ChildTabType: ChildTabType;
  ChildTabIndex: number;
}

export interface AppTabs {
  Tabs: AppTab[];
  ChildTabs: AppChildTab[];
}

export interface AppSection {
  SectionID: number;
  ChildTabID: number;
  SectionName: string;
  SectionType: SectionType;
  PositionIndex: number;
  RowNo: number;
  ColumnNo: number;
  RowSpan: number;
  ColSpan: number;
}

export interface AppColumn {
  ColumnID: number;
  TableID: number;
  ColumnText: string;
}

export interface AppColumns {
  DbColumns: AppColumn[];
  CustomColumns: AppColumn[];
}

export interface FinalUISchemaPayload {
  AppPages: AppPage[];
  AppTabs: AppTabs;
  AppSections: AppSection[];
  AppColumns: AppColumns;
  FinalUISchema: FinalUISchemaRow[];
  Buttons: string[];
}
