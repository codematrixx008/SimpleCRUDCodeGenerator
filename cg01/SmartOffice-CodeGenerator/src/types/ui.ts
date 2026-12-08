import type {
  AnyNode,
  Doc,
  NodeKind,
  NodePatch,
  SectionType,
  TabSchemaChild,
  TabSchemaTab,
  TableSchemaItem,
} from './model';

/* ------------------------------- app state ------------------------------- */

export type ThemeName = 'light' | 'dark';

export type SchemaModalTab = 'tabs' | 'sections' | 'table';

export interface Selection {
  kind: NodeKind;
  id: string;
  view?: 'pageList';
}

/** Modifier keys used when selecting controls (Ctrl/Cmd toggle, Shift range). */
export interface SelectionOptions {
  additive?: boolean;
  range?: boolean;
}

export interface ActivePath {
  pageId: string | null;
  tabId: string | null;
  childId: string | null;
}

export interface ContextMenuState {
  kind: NodeKind;
  id: string;
  x: number;
  y: number;
}

export type ToastTone = 'ok' | 'warn';

export interface ToastState {
  msg: string;
  tone: ToastTone;
}

export interface ClipboardState {
  kind: NodeKind;
  node: AnyNode;
}

export interface ToolsAvailability {
  tabControl: boolean;
  pageList: boolean;
  section: boolean;
  control: boolean;
}

/* --------------------------------- menus --------------------------------- */

export interface MenuActionItem {
  label: string;
  shortcut?: string;
  disabled?: boolean;
  checked?: boolean;
  danger?: boolean;
  separator?: false;
  onClick: () => void;
}

export interface MenuSeparator {
  separator: true;
  label?: never;
}

export type MenuItem = MenuActionItem | MenuSeparator;

/* ------------------------------ drag & drop ------------------------------ */

export type ToolKey = import('./model').RootKind | 'tabControl' | 'pageList' | 'sectionList' | 'sectionDetail' | 'control';

export type DragPayload =
  | { source: 'tool'; tool: ToolKey }
  | {
      source: 'canvas';
      kind: 'section' | 'control';
      id: string;
      ids?: string[];
      rowOffset: number;
      colOffset: number;
    }
  | { source: 'schema'; kind: 'tab'; key: string }
  | { source: 'schema'; kind: 'child'; tabKey: string; key: string }
  | { source: 'schema'; kind: 'section'; key: string }
  | { source: 'schema'; kind: 'column'; table: string; field: string; label?: string }
  | { source: 'related'; kind: 'table'; tableId: number; workspaceId: string }
  | { source: 'related'; kind: 'component'; tableId: number; workspaceId: string; component: string };

export interface DropTarget {
  kind?: 'page' | 'tab' | 'child' | 'section';
  pageId?: string | null;
  tabId?: string | null;
  childId?: string | null;
  sectionId?: string | null;
  row?: number;
  col?: number;
}

/* ------------------------- editor action interface ----------------------- */

/**
 * Actions exposed by the app shell to the designer panels. Keeping them in one
 * interface makes component props predictable and easy to extend.
 */
export interface EditorApi {
  doc: Doc;
  select: (kind: NodeKind, id: string) => void;
  update: (id: string, patch: NodePatch, key?: string) => void;
  updateMany: (ids: string[], patch: NodePatch, key?: string) => void;
  remove: (id: string) => boolean;
  removeMany: (ids: string[]) => void;
  toggleLockMany: (ids: string[], locked: boolean) => void;
  moveIndex: (id: string, dir: number) => void;
  moveIndexMany: (ids: string[], dir: number) => void;
  setControlListSelection: (ids: string[]) => void;
  setIndex: (id: string, value: number) => void;
  movePage: (id: string, dir: number) => void;
  toggleLock: (id: string) => void;
  finalSave: () => void;
  addPage: () => string | null;
  createSectionComponent: (sectionId: string, name: string) => void;
  createRelatedDesign: (sectionId: string, name: string) => void;
  returnToRelatedSection: () => void;
  generateRelatedSection: (sectionId: string) => void;
  generateHostRelated?: (sectionId: string) => void;
  relatedCatalog?: { pages: import('../models/designer/DesignerDocument').DesignerPage[]; loading: boolean; error: string; refresh: () => Promise<import('../models/designer/DesignerDocument').DesignerPage[] | null> };
  relatedHint?: { sectionId: string; component?: string } | null;
  createRelatedBundle?: (request: import('../model/relatedDesignDraft').RelatedDraftRequest) => boolean;
  openDesignUsage?: (pageId:number,layoutId?:number)=>void;
  openRelatedDesign?: (sectionId: string, clientKey?: string, pageId?: number) => void;
  editGlobalColumn?: (tableId: number, columnId: number) => void;
  editGlobalTable?: (tableId: number) => void;
  addTabControl: (pageId?: string | null) => string | null;
  addTab: (pageId?: string | null) => string | null;
  addChild: (tabId?: string | null) => string | null;
  addSection: (childId?: string | null, sectionType?: SectionType) => string | null;
  addControl: (
    sectionId?: string | null,
    tableName?: string | null,
    fieldName?: string | null
  ) => string | null;
  addTabByKey: (key: string, pageId?: string | null) => string | null;
  addChildByKey: (
    tabId: string | null | undefined,
    tabKey: string,
    childKey: string
  ) => string | null;
  addSectionByKey: (childId: string | null | undefined, key: string) => string | null;
  addColumn: (
    sectionId: string,
    tableName?: string | null,
    fieldName?: string | null
  ) => string | null;
  addAllColumns: (sectionId: string, table: TableSchemaItem) => void;
  toggleSchemaTab: (schemaTab: TabSchemaTab, checked: boolean) => void;
  toggleSchemaChild: (
    schemaTab: TabSchemaTab,
    schemaChild: TabSchemaChild,
    checked: boolean
  ) => void;
  autoLayout: () => void;
  openSchemas: (tab?: SchemaModalTab) => void;
}
