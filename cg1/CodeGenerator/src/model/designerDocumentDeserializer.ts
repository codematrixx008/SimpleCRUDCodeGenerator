import { isRootKind } from './designerRootRules';
import type { DesignerDocument } from '../models/designer/DesignerDocument';
import type { DesignerLayoutMapping, DesignerLayoutIdentity } from '../models/designer/DesignerLayoutContract';
import type { ChildNode, ControlNode, Doc, SectionNode, TableSchema, TabNode } from '../types/model';
import { createDoc } from './factory';
import { restoreConfiguredToolbarButtons } from './menuActions';
import { legacySectionPlacements } from './legacyLayoutAdapter';
import { settingsFromDocument } from './designerGridSettings';

/** Rebuild the exact two-level tab tree using only parent layout references. */
export function deserializeDesignerDocument(document: DesignerDocument, tables: TableSchema): Doc {
  if (document.SchemaVersion !== 3) throw new Error('Unsupported Designer schema version.');
  const doc = createDoc(tables);
  const identities: Record<string, DesignerLayoutIdentity> = {};
  const visited = new Set<number>();
  const clientKeys = new Set<string>();
  const options = new Map(document.AppLayoutProperties.map((item) => [item.LayoutID, item.Settings]));
  const children = (parent: number | null) => document.AppLayoutMappings.filter((row) => row.ParentLayoutID === parent)
    .sort((a, b) => (a.PositionIndex ?? 0) - (b.PositionIndex ?? 0) || a.LayoutID - b.LayoutID);
  const key = (row: DesignerLayoutMapping) => {
    if (visited.has(row.LayoutID)) throw new Error('Duplicate or cyclic layout.');
    visited.add(row.LayoutID);
    const id = row.ClientKey || `layout-${row.LayoutID}`;
    if (clientKeys.has(id)) throw new Error('Duplicate Designer client key.');
    clientKeys.add(id);
    identities[id] = { layoutId: row.LayoutID, entityId: row.PageID ?? row.TabID ?? row.SectionID ?? null };
    return id;
  };
  const settings = (row: DesignerLayoutMapping) => options.get(row.LayoutID) ?? {};
  const geometry = (row: DesignerLayoutMapping, width: number) => {
    const result = { row: (row.RowNo ?? 1) - 1, col: (row.ColumnNo ?? 1) - 1,
      rowSpan: row.RowSpan ?? 1, colSpan: row.ColSpan ?? width };
    if (!Object.values(result).every(Number.isSafeInteger) || result.row < 0 || result.col < 0 ||
        result.colSpan < 1 || result.rowSpan < 1 || result.col + result.colSpan > width) {
      throw new Error('The saved geometry is incompatible with this canvas. It has not been modified.');
    }
    return result;
  };
  function control(row: DesignerLayoutMapping, width: number): ControlNode {
    const opts = settings(row);
    const table = tables.tables.find((item) => item.columns.some((column) => column.id === row.ColumnID));
    const column = table?.columns.find((item) => item.id === row.ColumnID);
    const custom = opts.CustomControl;
    if (row.LayoutType === 'Control' && !column) throw new Error(`Column ${row.ColumnID} is outside the active metadata.`);
    if (row.LayoutType === 'CustomControl' && !custom) throw new Error('Missing custom control definition.');
    if (!['Control', 'CustomControl'].includes(row.LayoutType)) throw new Error('Unexpected section child.');
    return { id: key(row), type: 'Control', name: column?.name ?? custom!.name,
      label: opts.Label ?? column?.label ?? custom!.name, table: table?.name ?? custom!.table,
      field: column?.name ?? custom!.field, dataType: column?.type ?? custom!.dataType,
      columnId: column?.id, tableId: table?.id, schemaId: column?.id ?? null,
      locked: opts.Locked ?? false, index: row.PositionIndex ?? 0, ...geometry(row, width) };
  }
  const rootOf=(row:DesignerLayoutMapping):number|null=>{
    const seen=new Set<number>();let current:DesignerLayoutMapping|undefined=row;
    while(current&&current.ParentLayoutID!==null){if(seen.has(current.LayoutID))return null;seen.add(current.LayoutID);const parent:number=current.ParentLayoutID;current=document.AppLayoutMappings.find(r=>r.LayoutID===parent);}
    return current?.LayoutID??null;
  };
  function gridSettings(gridId: number | null, referenceOnly: boolean|undefined, row:DesignerLayoutMapping) {
    const config = settingsFromDocument(document, gridId);
    if (!config) {
      if (gridId != null) throw new Error(`Missing registered grid ${gridId}.`);
      return undefined;
    }
    if (!tables.tables.some((table) => table.id === config.tableId)) {
      throw new Error(`Grid ${gridId} uses a table outside the active metadata.`);
    }
    return { ...config, referenceOnly: referenceOnly || (config.openTabId != null &&
      !document.AppLayoutMappings.some(r=>r.TabID===config.openTabId && rootOf(r)===rootOf(row))) };
  }
  function section(row: DesignerLayoutMapping, canvasWidth: number, childTabId: number | null, fallbackRow = 0): SectionNode {
    const definition = document.AppSections.find((item) => item.SectionID === row.SectionID);
    if (row.LayoutType !== 'Section' || !definition || !['Form', 'Grid'].includes(definition.SectionType)) {
      throw new Error('Unsupported legacy row or missing section definition.');
    }
    const opts = settings(row);
    const width = opts.SectionColumns ?? canvasWidth;
    if (!Number.isSafeInteger(width) || width < 1 || width > 12) throw new Error('This section uses an unsupported inner grid.');
    return { id: key(row), type: 'Section', name: definition.SectionTitle, schemaKey: null,
      sectionType: definition.SectionType === 'Grid' ? 'List' : 'Detail', index: row.PositionIndex ?? 0,
      locked: opts.Locked ?? false, autoHeight: opts.AutoHeight, columns: width,
      visible: definition.IsVisible, isCollapsible: definition.IsCollapsible, defaultExpanded: definition.DefaultExpanded,
      gridSettings: gridSettings(definition.GridID, opts.GridReferenceOnly,row),
      relatedGrid: opts.RelatedGrid,
      menuButtons: restoreConfiguredToolbarButtons(definition.SectionType === 'Grid' ? 'List' : 'Detail',
        document.ToolbarActions.filter((item) => item.ChildTabId === childTabId && item.SectionId === definition.SectionName), opts.MenuButtons),
      ...geometry(row.RowNo == null ? { ...row, RowNo: fallbackRow + 1 } : row, canvasWidth), controls: children(row.LayoutID).map((item) => control(item, width)) };
  }
  function child(row: DesignerLayoutMapping, parentId: string, canvasWidth: number): ChildNode {
    const definition = document.AppTabs.ChildTabs.find((item) => item.TabID === row.TabID);
    if (row.LayoutType !== 'Tab' || !definition || !['List', 'Detail', 'Section'].includes(definition.TabType)) {
      throw new Error('Expected an explicit child tab.');
    }
    const opts = settings(row);
    const type = opts.ChildTabType ?? (definition.TabType === 'List' ? 'List' : 'Detail');
    if (type !== 'List' && type !== 'Detail') throw new Error('Invalid child tab type.');
    const grid = document.AppGrids.find((item) => item.GridID === definition.GridID);
    const gridColumns = document.AppGridColumns.filter((item) => item.GridID === grid?.GridID)
      .sort((a, b) => a.ColumnOrder - b.ColumnOrder);
    const savedActions = document.ToolbarActions.filter((item) => item.ChildTabId === definition.TabID && item.SectionId === '')
      .sort((a, b) => a.ActionOrder - b.ActionOrder);
    const menu = restoreConfiguredToolbarButtons(type, savedActions, opts.MenuButtons);
    return { id: key(row), type: 'Child', tabId: parentId, name: definition.TabTitle || definition.TabName, schemaKey: null,
      childTabType: type, index: row.PositionIndex ?? 0, visible: definition.IsVisible,
      locked: opts.Locked ?? false, showMenuBar: opts.ShowMenuBar, menuButtons: menu,
      gridSettings: gridSettings(definition.GridID, opts.GridReferenceOnly,row),
      pageList: grid ? { ...opts.PageList, gridId: grid.GridID, tableId: grid.TableID, manual: type === 'Detail' ? true : opts.PageList?.manual, order: gridColumns.map((item) => String(item.ColumnID)),
        hidden: gridColumns.filter((item) => item.IsHidden).map((item) => String(item.ColumnID)) } : opts.PageList,
      sections: legacySectionPlacements(children(row.LayoutID), children, (legacyRow) => { key(legacyRow); }, canvasWidth)
        .map((item, index) => section(item, canvasWidth, definition.TabID, index)) };
  }
  for (const root of children(null)) {
    const definition = document.AppPages.find((item) => item.PageID === root.PageID);
    if (!isRootKind(root.LayoutType) || !definition) throw new Error('Missing page definition.');
    const direct = children(root.LayoutID);
    const beforePage = new Set(visited);
    const legacy = direct.length > 0 && direct.every((row) => row.LayoutType === 'Tab' &&
      document.AppTabs.ChildTabs.some((tab) => tab.TabID === row.TabID));
    const canvasWidth = settings(root).LayoutUnits ?? (legacy || direct.some((row) => children(row.LayoutID).some((item) => children(item.LayoutID).some((descendant) => descendant.LayoutType === 'Row'))) ? 12 : 8);
    if (canvasWidth !== 8 && canvasWidth !== 12) throw new Error('Unsupported canvas width.');
    const id = key(root);
    const opts = settings(root);
    const sectionComponent = opts.ComponentName !== undefined || opts.OwningModulePageID !== undefined
      ? { ComponentName: opts.ComponentName ?? '', OwningModulePageID: opts.OwningModulePageID, AddEditDesignPageID: opts.AddEditDesignPageID, ContextBindings: opts.ContextBindings, Dependencies: opts.Dependencies }
      : undefined;
    if (root.LayoutType !== 'Page' && !direct.some((row) => row.LayoutType === 'Tab')) {
      doc.pages.push({ id, type: 'Page', rootKind: root.LayoutType, name: definition.PageName,
        pageTitle: definition.PageTitle, primaryTableId: definition.PrimaryTableID, crudModuleId: definition.CrudModuleID, showInMenu: false,
        tabs: [], sections: direct.map((row, index) => section(row, canvasWidth, null, index)),
        purpose: settings(root).DesignPurpose, presentation: settings(root).Presentation, sectionComponent,
        layoutUnits: canvasWidth, tabControl: false, locked: settings(root).Locked });
      continue;
    }
    const tabs: TabNode[] = legacy ? [{
      id: `legacy-parent-${root.LayoutID}`, type: 'Tab', name: definition.PageName,
      schemaKey: null, tableId: definition.PrimaryTableID ?? undefined, index: 0, visible: true, locked: false,
      children: direct.map((row) => child(row, `legacy-parent-${root.LayoutID}`, canvasWidth)),
    }] : direct.map((row) => {
      const tab = document.AppTabs.Tabs.find((item) => item.TabID === row.TabID);
      if (!tab || row.LayoutType !== 'Tab') throw new Error('Legacy flat tabs require explicit conversion before editing.');
      const tabId = key(row);
      return { id: tabId, type: 'Tab', name: tab.TabTitle || tab.TabName, schemaKey: null,
        tableId: settings(row).TableID ?? definition.PrimaryTableID ?? undefined,
        index: row.PositionIndex ?? 0, visible: tab.IsVisible, locked: settings(row).Locked ?? false,
        children: children(row.LayoutID).map((item) => child(item, tabId, canvasWidth)) };
    });
    doc.pages.push({ id, type: 'Page', rootKind: root.LayoutType, primaryTableId: definition.PrimaryTableID, crudModuleId: definition.CrudModuleID, purpose: settings(root).DesignPurpose, presentation: settings(root).Presentation, sectionComponent, name: definition.PageName, pageTitle: definition.PageTitle, showInMenu: definition.ShowInMenu, tabs, layoutUnits: canvasWidth, legacyConversion: legacy || document.AppLayoutMappings.some((row) => row.LayoutType === 'Row' && visited.has(row.LayoutID) && !beforePage.has(row.LayoutID)), tabControl: settings(root).TabControl ?? !!tabs.length, locked: settings(root).Locked });
  }
  if (visited.size !== document.AppLayoutMappings.length) throw new Error('Unreachable layout nodes.');
  doc.persistence = { identities, committed: document };
  return doc;
}
