/* =========================================================================
   Factories for the document and its nodes.
   ========================================================================= */

import type {
  AnyNode,
  ChildNode,
  ChildTabType,
  ControlNode,
  Doc,
  PageNode,
  SectionNode,
  SectionSchemaItem,
  SectionType,
  TableColumn,
  TableSchema,
  TabNode,
  TabSchemaChild,
  TabSchemaTab,
} from '../types/model';
import {
  DEFAULT_SECTION_SCHEMA,
  DEFAULT_TAB_SCHEMA,
  DEFAULT_TABLE_SCHEMA,
} from './defaults';
import { clone, GRID_COLS, normalizeTabName, toPageName, uid } from './helpers';
import { ensureSchemaIds } from './normalize';
import { findModuleTable } from './pageList';
import { cloneGridSettings } from './designerGridSettings';
import { isIncludedInForm } from './databaseMetadata';
import { findGridSpace, gridOverlap, gridPlacement } from './grid';
import type { GridPlacement } from './grid';
import { nextControlPlacement, sectionColumns, sectionRowSpanForControls } from './tree';

const DOC_VERSION = 5;

export function createDoc(tables: TableSchema = DEFAULT_TABLE_SCHEMA): Doc {
  return {
    version: DOC_VERSION,
    pages: [],
    schemas: {
      tabs: clone(DEFAULT_TAB_SCHEMA),
      sections: clone(DEFAULT_SECTION_SCHEMA),
      tables: clone(tables),
    },
    meta: { title: 'SmartOffice Code Generator', draftSavedAt: null },
  };
}

export function restoreDoc(saved: Partial<Doc>, tables: TableSchema = DEFAULT_TABLE_SCHEMA): Doc {
  const base = createDoc(tables);
  if (saved.version !== DOC_VERSION) {
    throw new Error('This draft is from an incompatible Designer version. Create a new page.');
  }
  const mergedSchemas = { ...base.schemas, ...saved.schemas, tables };
  const ids = new Set<string>();
  const validateNodes = (nodes: unknown, kinds: string[], lists: string[]) => {
    if (!Array.isArray(nodes)) throw new Error(`Invalid draft: expected a list of ${kinds[0]} nodes.`);
    for (const node of nodes) {
      if (!node || node.type !== kinds[0] || typeof node.id !== 'string' ||
        !node.id || ids.has(node.id) || typeof node.name !== 'string') {
        throw new Error(`Invalid draft: malformed or duplicate ${kinds[0]} node.`);
      }
      ids.add(node.id);
      if (lists.length) validateNodes(node[lists[0]], kinds.slice(1), lists.slice(1));
      if (node.pageList && (
        (node.pageList.order !== undefined && !Array.isArray(node.pageList.order)) ||
        (node.pageList.hidden !== undefined && !Array.isArray(node.pageList.hidden)) ||
        (node.pageList.schema && !Array.isArray(node.pageList.schema.columns))
      )) throw new Error('Invalid draft: malformed PageList settings.');
    }
  };
  validateNodes(saved.pages ?? [], ['Page', 'Tab', 'Child', 'Section', 'Control'], ['tabs', 'children', 'sections', 'controls']);
  for (const page of saved.pages ?? []) {
    if (page.sections) validateNodes(page.sections, ['Section', 'Control'], ['controls']);
    if (page.primaryTableId != null && !tables.tables.some((table) => table.id === page.primaryTableId))
      throw new Error('Draft references a table outside the active database metadata.');
    for (const section of page.sections ?? []) for (const control of section.controls) {
      if (control.columnId !== undefined && !tables.tables.some((table) => table.id === control.tableId && table.columns.some((column) => column.id === control.columnId)))
        throw new Error('Draft references a column outside the active database metadata.');
    }
  }
  if (!Array.isArray(mergedSchemas.tabs?.tabs) || !Array.isArray(mergedSchemas.sections?.sections) ||
    !Array.isArray(mergedSchemas.tables?.tables) ||
    mergedSchemas.tabs.tabs.some((tab) => !tab || !Array.isArray(tab.children) || tab.children.some((child) => !child)) ||
    mergedSchemas.sections.sections.some((section) => !section) ||
    mergedSchemas.tables.tables.some((table) =>
      !table || typeof table.name !== 'string' || !Array.isArray(table.columns) ||
      table.columns.some((column) => !column)
    ) || (saved.meta?.title !== undefined && typeof saved.meta.title !== 'string')) {
    throw new Error('Invalid draft: malformed schemas or document title.');
  }
  for (const page of saved.pages ?? []) {
    for (const tab of page.tabs) {
      if (tab.tableId !== undefined && !tables.tables.some((table) => table.id === tab.tableId)) {
        throw new Error('Draft references a table outside the active database metadata.');
      }
      for (const child of tab.children) {
        const listTableId = child.pageList?.tableId ?? child.pageList?.schema?.id;
        if (listTableId !== undefined && !tables.tables.some((table) => table.id === listTableId)) {
          throw new Error('Draft references a PageList table outside the active database metadata.');
        }
        for (const section of child.sections) {
          for (const control of section.controls) {
            if (control.columnId !== undefined && !tables.tables.some((table) =>
              table.id === control.tableId && table.columns.some((column) => column.id === control.columnId)
            )) {
              throw new Error('Draft references a column outside the active database metadata.');
            }
          }
        }
      }
    }
  }
  const schemas = { ...ensureSchemaIds(mergedSchemas), tables };
  const savedVersion = saved.version ?? 0;
  return {
    ...base,
    ...saved,
    pages: (saved.pages ?? base.pages).map((page) => ({
      ...page,
      tabs: page.tabs.map((tab) => ({
        ...tab,
        name: normalizeTabName(tab.name) || 'Tab',
        children: tab.children.map((child) => ({
          ...child,
          name: normalizeTabName(child.name) || 'Child',
          sections: child.sections.map((section) => restoreControlGrid({
            ...section,
            controls: section.controls.map((control) => {
              const table = tables.tables.find((item) => item.id === control.tableId);
              const column = table?.columns.find((item) => item.id === control.columnId);
              const previous = (Array.isArray(saved.schemas?.tables?.tables) ? saved.schemas.tables.tables : []).find((item) => item.id === control.tableId)
                ?.columns.find((item) => item.id === control.columnId);
              return column && table ? {
                ...control,
                table: table.name,
                name: column.name,
                field: column.name,
                label: !previous || control.label === previous.label ? column.label : control.label,
                dataType: column.type,
              } : control;
            }),
          })),
        })),
      })),
    })),
    version: Math.max(savedVersion, DOC_VERSION),
    schemas,
    meta: { ...base.meta, ...saved.meta },
  };
}

/** Repair saved control placements that collide when rendered in the section grid. */
function restoreControlGrid(section: SectionNode): SectionNode {
  const cols = sectionColumns(section);
  const occupied: GridPlacement[] = [];
  const displaced: ControlNode[] = [];
  for (const control of section.controls) {
    const position = gridPlacement(control, cols);
    if (position.row === control.row && position.rowSpan === control.rowSpan &&
        position.col === control.col && position.colSpan === control.colSpan &&
        !occupied.some((box) => gridOverlap(box, position))) {
      occupied.push(position);
    } else {
      displaced.push(control);
    }
  }
  if (!displaced.length) return section;

  const repaired = new Map<string, GridPlacement>();
  for (const control of displaced) {
    const position = findGridSpace(gridPlacement(control, cols), occupied, cols);
    repaired.set(control.id, position);
    occupied.push(position);
  }
  const controls = section.controls.map((control) => ({ ...control, ...repaired.get(control.id) }));
  return {
    ...section,
    controls,
    ...(section.autoHeight ? { rowSpan: sectionRowSpanForControls(controls, cols) } : {}),
  };
}

export function makePage(name = 'Page1'): PageNode {
  // Page names always start with an uppercase letter.
  const pageName = toPageName(name) || 'Page1';
  return { id: uid('page'), type: 'Page', name: pageName, tabs: [], tabControl: false, layoutUnits: GRID_COLS };
}

export function initializeTabControl(
  page: PageNode,
  tables: TableSchema,
  tableId?: number,
): PageNode {
  if (page.tabs?.length) return { ...page, tabControl: true };

  const tab = makeTabFromSchema({ name: page.name });
  const table = tableId === undefined
    ? findModuleTable(tab, tables)
    : tables.tables.find((item) => item.id === tableId);
  if (tableId !== undefined && !table) {
    throw new Error('The selected table is not in the active database metadata.');
  }
  tab.tableId = table?.id;
  const list = makeChild(tab.id, { name: 'List' }, 0, 'List');
  const detail = makeChild(tab.id, { name: 'Detail' }, 1, 'Detail');
  const section = makeSection({ name: 'Detail' }, 0, 'Detail');
  // The auto Detail section uses 4 inner columns on the 8-column canvas.
  section.columns = 4;
  section.colSpan = 4;
  section.autoHeight = true;
  if (table) {
    const formColumns = table.columns.filter((column) =>
      !column.metadata || (
        column.id !== table.metadata?.primaryKeyColumnId &&
        isIncludedInForm(column.metadata) &&
        column.metadata.isHidden !== true &&
        !!column.metadata.controlType &&
        !!column.metadata.fieldName
      )
    );
    for (const [index, column] of formColumns.entries()) {
      const control = makeControl(column, table.name, index);
      section.controls.push({ ...control, ...nextControlPlacement(section.controls, 4) });
    }
  }
  // Fit the initial height to the field rows so no inner scrollbar appears.
  section.rowSpan = sectionRowSpanForControls(section.controls, 4);
  detail.sections = [section];
  tab.children = [list, detail];
  return { ...page, tabControl: true, tabs: [tab] };
}

export function makeChild(
  tabId: string,
  schemaChild: Partial<TabSchemaChild> = {},
  index = 0,
  childTabType: ChildTabType = 'List'
): ChildNode {
  return {
    id: uid('child'),
    type: 'Child',
    schemaId: schemaChild.id ?? null,
    name: normalizeTabName(schemaChild.name ?? '') || 'Child',
    tabId,
    childTabType,
    schemaKey: schemaChild.key || null,
    index,
    visible: true,
    locked: false,
    sections: [],
  };
}

/** Loose tab-schema input used when building local tabs. */
export type TabSchemaDraft = Partial<Omit<TabSchemaTab, 'children'>> & {
  children?: Array<Partial<TabSchemaChild>>;
};

export function makeTabFromSchema(
  schemaTab: TabSchemaDraft = {},
  index = 0,
  includeChildren = false
): TabNode {
  const tab: TabNode = {
    id: uid('tab'),
    type: 'Tab',
    schemaId: schemaTab.id ?? null,
    name: normalizeTabName(schemaTab.name ?? '') || 'Tab',
    schemaKey: schemaTab.key || null,
    index,
    visible: true,
    locked: false,
    children: [],
  };
  if (includeChildren && schemaTab.children) {
    tab.children = schemaTab.children.map((child, childIndex) =>
      makeChild(tab.id, child, childIndex)
    );
  }
  return tab;
}

export function makeSection(
  schemaSection: Partial<SectionSchemaItem> = {},
  index = 0,
  sectionType: SectionType = 'List'
): SectionNode {
  return {
    id: uid('sec'),
    type: 'Section',
    schemaId: schemaSection.id ?? null,
    name: schemaSection.name || `${sectionType} Section ${index + 1}`,
    sectionType,
    schemaKey: schemaSection.key || null,
    index,
    row: 0,
    col: 0,
    rowSpan: 1,
    colSpan: 4,
    columns: sectionType === 'Detail' ? 4 : GRID_COLS,
    locked: false,
    controls: [],
  };
}

export function makeControl(
  column: Partial<TableColumn> = {},
  tableName = 'Table',
  index = 0
): ControlNode {
  const name = column.name || 'field';
  return {
    id: uid('ctl'),
    type: 'Control',
    schemaId: column.id ?? null,
    columnId: column.metadata?.columnId ?? column.id,
    tableId: column.metadata?.tableId,
    name,
    label: column.label || name,
    table: tableName || 'Table',
    field: name,
    dataType: column.type || 'text',
    index,
    row: 0,
    col: 0,
    rowSpan: 1,
    colSpan: 4,
    locked: false,
  };
}

/** Deep copy with fresh ids (used by copy / duplicate / paste). */
export function cloneNodeDeep<T extends AnyNode>(node: T): T {
  if (!node) return node;

  if (node.type === 'Page' || 'tabs' in node) {
    const source = node as PageNode;
    const page: PageNode = { ...source, id: uid('page'), legacyConversion: undefined };
    page.sections = source.sections?.map((section) => cloneNodeDeep(section));
    page.tabs = (source.tabs || []).map((tab) =>
      cloneNodeDeep({ ...tab, type: 'Tab' as const })
    );
    return page as T;
  }

  if (node.type === 'Tab' || 'children' in node) {
    const source = node as TabNode;
    const tab: TabNode = { ...source, id: uid('tab') };
    tab.children = (source.children || []).map((child) =>
      cloneNodeDeep({ ...child, type: 'Child' as const, tabId: tab.id })
    );
    return tab as T;
  }

  if (node.type === 'Child' || 'sections' in node) {
    const source = node as ChildNode;
    const child: ChildNode = {
      ...source,
      id: uid('child'),
      gridSettings: source.gridSettings ? cloneGridSettings(source.gridSettings) : undefined,
      pageList: source.pageList ? {
        ...source.pageList,
        gridId: source.gridSettings?.referenceOnly ? source.gridSettings.gridId : undefined,
        newGrid: !source.gridSettings?.referenceOnly,
        order: source.pageList.order?.slice(),
        hidden: source.pageList.hidden?.slice(),
      } : undefined,
      menuButtons: source.menuButtons?.map((button) => ({ ...button })),
    };
    child.sections = (source.sections || []).map((section) =>
      cloneNodeDeep({ ...section, type: 'Section' as const })
    );
    return child as T;
  }

  if (node.type === 'Section' || 'controls' in node) {
    const source = node as SectionNode;
    const section: SectionNode = {
      ...source,
      id: uid('sec'),
      gridSettings: source.gridSettings ? cloneGridSettings({ ...source.gridSettings,
        ...(source.relatedGrid?.ComponentDesignPageID || source.relatedGrid?.componentDesignClientKey ? {referenceOnly:true} : {}) }) : undefined,
      relatedGrid: source.relatedGrid ? structuredClone(source.relatedGrid) : undefined,
      menuButtons: source.menuButtons?.map((button) => ({ ...button })),
    };
    section.controls = (source.controls || []).map((control) =>
      cloneNodeDeep({ ...control, type: 'Control' as const })
    );
    return section as T;
  }

  return { ...node, id: uid('ctl') } as T;
}
