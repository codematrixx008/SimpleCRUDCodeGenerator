import { resolveSectionGridBinding } from './sectionGridBinding';
import { resolveSectionComponent } from './sectionComponentIdentity';
import { effectiveRootKind } from './designerRootRules';
import type { Doc, TableSchemaItem, ChildNode, SectionNode } from '../types/model';
import type { DesignerDocument, DesignerGridColumn } from '../models/designer/DesignerDocument';
import { serializeDesignerLayouts } from './designerLayoutSerializer';
import { childMenuButtons, sectionMenuButtons } from './menuActions';
import { findModuleTable, getPageList, hasPageList } from './pageList';
import { slug } from './helpers';
import { defaultGridColumn } from './designerGridSettings';

/** Convert the working tree into table definitions and explicit layout references. */
export function serializeDesignerDocument(
  doc: Doc,
  reviewedDeletionRevisions?: ReadonlyMap<number, string>,
): DesignerDocument {
  const previous = doc.persistence?.committed;
  const layouts = serializeDesignerLayouts(doc, doc.persistence?.identities);
  const result: DesignerDocument = {
    SchemaVersion: 3,
    DeletedPageIDs: doc.pendingPageDeletes ?? [],
    Revisions: {},
    ...layouts,
    AppPages: [],
    AppTabs: { Tabs: [], ChildTabs: [] },
    AppSections: [],
    AppColumns: { DbColumns: [] },
    AppGrids: [],
    AppGridColumns: [],
    AppGridSources: [],
    ToolbarActions: [],
  };
  for (const id of result.DeletedPageIDs ?? []) {
    const revision = previous?.Revisions[String(id)];
    if (!revision) throw new Error('Cannot delete a page that was not loaded from SQL Server.');
    result.Revisions[String(id)] = reviewedDeletionRevisions?.get(id) ?? revision;
  }
  const byKey = new Map(layouts.AppLayoutMappings.map((row) => [row.ClientKey, row]));
  const columns = new Map<number, number>();
  const referenceColumn = (id: number, tableId: number) => {
    const existing = columns.get(id);
    if (existing !== undefined && existing !== tableId) {
      throw new Error(`Column ${id} has inconsistent table references.`);
    }
    columns.set(id, tableId);
  };
  const oldTabs = [...(previous?.AppTabs.Tabs ?? []), ...(previous?.AppTabs.ChildTabs ?? [])];
  const liveTabIds = new Set(layouts.AppLayoutMappings.flatMap((row) => row.TabID == null ? [] : [row.TabID]));
  const removedTabIds = new Set(oldTabs.filter((tab) => !liveTabIds.has(tab.TabID)).map((tab) => tab.TabID));
  const settings = new Map(layouts.AppLayoutProperties.map((item) => [item.LayoutID, item]));
  // Unknown future settings belong to their placement; retain them on edits.
  for (const item of layouts.AppLayoutProperties) {
    const old = previous?.AppLayoutProperties.find((entry) => entry.LayoutID === item.LayoutID);
    if (old) item.Settings = { ...old.Settings, ...item.Settings };
    for (const [key, value] of Object.entries(item.Settings)) {
      if (value === undefined) delete item.Settings[key as keyof typeof item.Settings];
    }
    // Commit receipts are server-owned and not part of the working design.
    delete item.Settings.LastSaveRequestId;
    delete item.Settings.LastSaveHash;
    delete item.Settings.LastSaveStateHash;
    delete item.Settings.LastSaveClientKey;
  }

  let temporarySourceId = 0;

  function addGrid(table: TableSchemaItem, owner: ChildNode | SectionNode, oldGridId: number | null,
    detailId: number | null, list?: ReturnType<typeof getPageList>): number {
    const config = owner.gridSettings;
    const selectedId = config ? config.gridId : oldGridId;
    const oldGrid = previous?.AppGrids.find((grid) => grid.GridID === selectedId);
    if (oldGrid && oldGrid.TableID !== table.id) {
      throw new Error('Changing the source of an existing grid requires a new grid.');
    }
    const gridId = config?.gridId ?? oldGrid?.GridID ?? -Math.abs(byKey.get(owner.id)!.LayoutID);
    const primary = config?.rowIdColumnId ?? table.metadata?.primaryKeyColumnId ?? oldGrid?.RowIdColumnId;
    if (!primary) throw new Error(`Missing registered primary key for ${table.name}.`);
    const requestedOpenTab = config?.gridId != null
      ? config.openTabId ?? null
      : owner.type === 'Child' ? detailId : oldGrid?.OpenTabId ?? null;
    // A removed owned detail tab cannot remain a navigation target. Shared/external
    // grids are protected by the repository, not silently reassigned.
    const openTabId = requestedOpenTab != null && removedTabIds.has(requestedOpenTab)
      ? null : requestedOpenTab;
    const executionMode = config?.executionMode ?? oldGrid?.ExecutionMode;
    const executionRouteKey = config?.executionRouteKey !== undefined ? config.executionRouteKey : oldGrid?.ExecutionRouteKey;
    const definition = {
      GridID: gridId,
      TableID: table.id,
      RowIdColumnId: primary,
      OpenTabId: openTabId,
      SchemaVersion: config?.schemaVersion ?? oldGrid?.SchemaVersion ?? 1,
      ...(gridId < 0 ? { ExecutionMode: 'Standard', ExecutionRouteKey: null } : {
        ...(executionMode !== undefined ? { ExecutionMode: executionMode } : {}),
        ...(executionRouteKey !== undefined ? { ExecutionRouteKey: executionRouteKey } : {}),
      }),
    };
    const existing = result.AppGrids.find((grid) => grid.GridID === gridId);
    if (existing) {
      const sortedColumns = (rows: DesignerGridColumn[]) => JSON.stringify([...rows].sort((a, b) => a.ColumnID - b.ColumnID));
      const sameColumns = config && sortedColumns(result.AppGridColumns.filter((row) => row.GridID === gridId)) ===
        sortedColumns(config.columns.map((row) => ({ ...row, GridID: gridId })));
      const sortedSources = (rows: DesignerDocument['AppGridSources']) => JSON.stringify([...rows].sort((a, b) => a.SourceID - b.SourceID));
      const sameSources = config && sortedSources(result.AppGridSources.filter((row) => row.GridID === gridId)) ===
        sortedSources(config.sources.map((row) => ({ ...row, GridID: gridId })));
      if (!sameColumns || !sameSources || JSON.stringify(existing) !== JSON.stringify(definition)) {
        throw new Error('Conflicting configurations for the same GridID. Use a separate grid for edits.');
      }
      return gridId;
    }
    result.AppGrids.push(definition);
    if (config) {
      const rows = config.columns.map((column) => ({ ...column, GridID: gridId }));
      for (const column of rows) {
        const registered = doc.schemas.tables.tables.find((item) => item.columns.some((field) => field.id === column.ColumnID));
        if (registered) referenceColumn(column.ColumnID, registered.id);
      }
      result.AppGridColumns.push(...rows);
      if (config.sources.length) {
        const sourceIds = new Map(config.sources.map((source) => [source.SourceID,
          source.SourceID > 0 && gridId > 0 ? source.SourceID : --temporarySourceId]));
        result.AppGridSources.push(...config.sources.map((source) => ({ ...source, GridID: gridId,
          SourceID: sourceIds.get(source.SourceID)!,
          ParentSourceId: source.ParentSourceId == null ? null : sourceIds.get(source.ParentSourceId) ?? source.ParentSourceId,
        })));
      } else {
        result.AppGridSources.push({ SourceID: --temporarySourceId, GridID: gridId, TableID: table.id, ParentSourceId: null, RelationId: null });
      }
      return gridId;
    }
    const priorColumns = previous?.AppGridColumns.filter((column) => column.GridID === gridId) ?? [];
    const candidates = list?.columns ?? table.columns
      .filter((column) => !oldGrid || priorColumns.some((item) => item.ColumnID === column.id))
      .map((column) => ({ ...column, visible: column.id !== primary }));
    // Preserve columns from joined sources and all existing display metadata.
    const rows: DesignerGridColumn[] = candidates.map((column, index) => {
      const prior = priorColumns.find((item) => item.ColumnID === column.id);
      referenceColumn(column.id, table.id);
      return {
        ...defaultGridColumn(column, index, !column.visible), GridID: gridId,
        ...prior,
        ...(list ? { ColumnOrder: index, IsHidden: !column.visible } : {}),
      };
    });
    for (const prior of priorColumns) {
      if (!rows.some((row) => row.ColumnID === prior.ColumnID)) rows.push(prior);
    }
    result.AppGridColumns.push(...rows);
    const sources = previous?.AppGridSources.filter((source) => source.GridID === gridId) ?? [];
    result.AppGridSources.push(...(sources.length ? sources : [{
      SourceID: --temporarySourceId, GridID: gridId, TableID: table.id, ParentSourceId: null, RelationId: null,
    }]));
    return gridId;
  }

  // One canonical allocation for a loaded reusable definition, including a new unsaved GridID.
  // The host placement retains its own layout/section identity, never a duplicate grid.
  const componentGrids = new Map<number, number>();
  function addComponentGrid(page: import('../types/model').PageNode): number {
    const pageID = byKey.get(page.id)!.PageID!;
    const existing = componentGrids.get(pageID);
    if (existing !== undefined) return existing;
    const definition = page.sections?.[0];
    const source = doc.schemas.tables.tables.find(t => t.id === page.primaryTableId);
    if (!definition?.gridSettings || !source || definition.gridSettings.tableId !== source.id) throw new Error('Invalid reusable SectionList grid.');
    const prior = previous?.AppSections.find(s => s.SectionID === byKey.get(definition.id)?.SectionID);
    const gridId = addGrid(source, definition, prior?.GridID ?? null, null);
    componentGrids.set(pageID, gridId);
    return gridId;
  }

  function appendSections(sections: import('../types/model').SectionNode[], table: import('../types/model').TableSchemaItem | undefined, childID: number | null, ownerPage: import('../types/model').PageNode) {
    for (const section of sections) {
      const sectionId = byKey.get(section.id)!.SectionID!;
      const prior = previous?.AppSections.find((item) => item.SectionID === sectionId);
      if (section.relatedGrid && section.controls.length) throw new Error('Related grids cannot contain form controls.');
      const binding = resolveSectionGridBinding(doc, ownerPage, section, key => byKey.get(key)?.PageID ?? null);
      const layoutSettings = settings.get(byKey.get(section.id)!.LayoutID)!.Settings;
      if (binding) layoutSettings.RelatedGrid = binding;
      else delete layoutSettings.RelatedGrid;
      if (childID === null && section.sectionType === 'List' && section.controls.length) throw new Error('Grid sections cannot contain form controls.');
      let sectionGrid: number | null = null;
      if (section.sectionType === 'List') {
        const source = doc.schemas.tables.tables.find((item) => item.id === (section.gridSettings?.tableId ?? previous?.AppGrids.find((grid) => grid.GridID === prior?.GridID)?.TableID)) ?? table;
        if (!source) throw new Error(`Select a source table for ${section.name}.`);
        const linkedDefinition = binding?.ComponentDesignPageID === undefined ? undefined :
          doc.pages.find(p => byKey.get(p.id)?.PageID === binding.ComponentDesignPageID);
        if (linkedDefinition) sectionGrid = addComponentGrid(linkedDefinition);
        else if (ownerPage.sectionComponent && ownerPage.sections?.[0]?.id === section.id) sectionGrid = addComponentGrid(ownerPage);
        else sectionGrid = addGrid(source, section, prior?.GridID ?? null, null);
      }
      const sectionName = prior?.SectionName ?? `designer-${section.id}`;
      const sectionButtons = sectionMenuButtons(section);
      if (childID === null && sectionButtons.some((button) => button.visible && button.actionId != null))
        throw new Error('Direct-section runtime toolbar actions are not supported.');
      settings.get(byKey.get(section.id)!.LayoutID)!.Settings.MenuButtons = sectionButtons;
      if (childID !== null) result.ToolbarActions.push(...sectionButtons.filter((button) => button.visible && button.actionId != null)
        .map((button, index) => ({ ChildTabId: childID, SectionId: sectionName, ActionId: button.actionId!, ActionOrder: index })));
      result.AppSections.push({ SectionID: sectionId, SectionName: sectionName,
        SectionTitle: section.name, SectionType: section.sectionType === 'List' ? 'Grid' : 'Form',
        FormID: prior?.FormID ?? null, GridID: sectionGrid, SortOrder: section.index,
        IsCollapsible: section.isCollapsible ?? prior?.IsCollapsible ?? true,
        DefaultExpanded: section.defaultExpanded ?? prior?.DefaultExpanded ?? true,
        IsVisible: section.visible ?? prior?.IsVisible ?? true });
      for (const control of section.controls) {
        if (control.columnId != null && control.tableId != null) referenceColumn(control.columnId, control.tableId);
      }
    }
  }

  const pageNames = new Set<string>();
  const pageKeys = new Set<string>();
  const componentNames = new Set<string>();
  for (const [pageIndex, page] of doc.pages.entries()) {
    const pageID = byKey.get(page.id)!.PageID!;
    const rootSettings = settings.get(byKey.get(page.id)!.LayoutID)!.Settings;
    const component = resolveSectionComponent(doc, page, key => byKey.get(key)?.PageID ?? null);
    // Remove stale component-only settings when a definition is explicitly cleared.
    delete rootSettings.ComponentName;
    delete rootSettings.ContextBindings;
    delete rootSettings.Dependencies;
    delete rootSettings.OwningModulePageID;
    delete rootSettings.AddEditDesignPageID;
    if (component) {
      const outputKey = `${component.OwningModulePageID}:${component.ComponentName.toLowerCase()}`;
      if (componentNames.has(outputKey)) throw new Error('Duplicate SectionList component name in owning module.');
      componentNames.add(outputKey);
      Object.assign(rootSettings, component);
    }
    const oldPage = previous?.AppPages.find((item) => item.PageID === pageID);
    if (oldPage && previous?.Revisions[String(pageID)]) result.Revisions[String(pageID)] = previous.Revisions[String(pageID)];
    const pageName = page.name.trim().toLowerCase();
    const pageKey = oldPage?.PageKey ?? slug(page.name);
    if (!pageName || !pageKey || pageNames.has(pageName) || pageKeys.has(pageKey.toLowerCase())) {
      throw new Error('Page names and keys must be non-empty and unique.');
    }
    pageNames.add(pageName);
    pageKeys.add(pageKey.toLowerCase());
    const primaryTable = page.tabs.map((tab) => findModuleTable(tab, doc.schemas.tables)).find(Boolean);
    const primaryTableId = page.primaryTableId !== undefined ? page.primaryTableId : oldPage?.PrimaryTableID ?? primaryTable?.id ?? null;
    if (page.crudModuleId != null && (!Number.isSafeInteger(page.crudModuleId) || page.crudModuleId <= 0 || effectiveRootKind(page) !== 'Page' || primaryTableId == null || (page.purpose != null && page.purpose !== 'Main')))
      throw new Error('A CRUD module requires a positive reviewed module identity and an assigned Main Page table.');
    result.AppPages.push({ PageID: pageID, PageName: page.name, PageTitle: page.pageTitle ?? oldPage?.PageTitle ?? page.name,
      PageKey: pageKey, PrimaryTableID: primaryTableId,
      ...(page.crudModuleId != null ? { CrudModuleID: page.crudModuleId } : {}),
      ShowInMenu: effectiveRootKind(page) === 'Page' && (page.showInMenu ?? oldPage?.ShowInMenu ?? true), SortOrder: oldPage?.SortOrder ?? pageIndex, IsActive: oldPage?.IsActive ?? true });
    const kind = effectiveRootKind(page);
    const explicitTable = page.primaryTableId == null ? undefined : doc.schemas.tables.tables.find((item) => item.id === page.primaryTableId);
    if (page.primaryTableId != null && !explicitTable) throw new Error('Select a registered primary table.');
    if (page.purpose && ['Main','AddEdit','Search','Lookup'].includes(page.purpose) && !explicitTable) throw new Error('Select a primary table.');
    if (kind !== 'Page') {
      const table = doc.schemas.tables.tables.find((item) => item.id === page.primaryTableId);
      if (!page.purpose) throw new Error('Select a design purpose.');
      if (['AddEdit', 'Search', 'Lookup'].includes(page.purpose) && !table) throw new Error('Select a primary table.');
      for (const section of [...(page.sections ?? []), ...page.tabs.flatMap((tab) => tab.children.flatMap((child) => child.sections))]) {
        for (const control of section.controls) {
          if (control.columnId != null && control.tableId !== table?.id) throw new Error('Control is outside the primary table.');
        }
      }
      appendSections(page.sections ?? [], table, null, page);
    }
    for (const tab of page.tabs) {
      const tabID = byKey.get(tab.id)!.TabID!;
      const old = oldTabs.find((item) => item.TabID === tabID);
      result.AppTabs.Tabs.push({ TabID: tabID, TabName: old?.TabTitle === tab.name ? old.TabName : tab.name, TabTitle: tab.name,
        TabType: 'Tab', SortOrder: tab.index, FormID: old?.FormID ?? null, GridID: null,
        IsVisible: tab.visible, IsActive: old?.IsActive ?? true });
      const table = findModuleTable(tab, doc.schemas.tables);
      const detail = tab.children.find((child) => child.childTabType === 'Detail');
      const detailId = detail ? byKey.get(detail.id)!.TabID : null;
      for (const child of tab.children) {
        const layout = byKey.get(child.id)!;
        const childID = layout.TabID!;
        const oldChild = oldTabs.find((item) => item.TabID === childID);
        let gridId: number | null = null;
        if (hasPageList(child)) {
          const list = getPageList(child, tab, doc.schemas.tables);
          if (!list.schema) throw new Error(`Select a table for ${tab.name} / ${child.name}.`);
          const source = child.gridSettings ? doc.schemas.tables.tables.find((item) => item.id === child.gridSettings?.tableId) : list.schema;
          if (!source) throw new Error('Select a registered grid source table.');
          gridId = addGrid(source, child, child.pageList?.newGrid ? null : oldChild?.GridID ?? null, detailId, list);
        }
        result.AppTabs.ChildTabs.push({ TabID: childID, TabName: oldChild?.TabTitle === child.name ? oldChild.TabName : child.name, TabTitle: child.name,
          TabType: oldChild?.TabType === 'Section' && child.childTabType === 'Detail' ? 'Section' : child.childTabType ?? 'List', SortOrder: child.index, FormID: oldChild?.FormID ?? null,
          GridID: gridId, IsVisible: child.visible, IsActive: oldChild?.IsActive ?? true });
        const buttons = childMenuButtons(child);
        settings.get(layout.LayoutID)!.Settings.MenuButtons = buttons;
        result.ToolbarActions.push(...buttons.filter((button) => button.visible && button.actionId != null)
          .map((button, index) => ({ ChildTabId: childID, SectionId: '', ActionId: button.actionId!, ActionOrder: index })));
        // Unmapped legacy toolbar scopes are preserved. Mapped scopes are edited with their section.
        const oldChildLayout = previous?.AppLayoutMappings.find((row) => row.TabID === childID);
        const oldSectionKeys = new Set<string>();
        if (oldChildLayout && previous) {
          const oldLayouts = new Map(previous.AppLayoutMappings.map((row) => [row.LayoutID, row]));
          for (const placement of previous.AppLayoutMappings.filter((row) => row.SectionID != null)) {
            let ancestor = placement.ParentLayoutID;
            const seen = new Set<number>();
            while (ancestor != null && !seen.has(ancestor)) {
              if (ancestor === oldChildLayout.LayoutID) {
                const definition = previous.AppSections.find((row) => row.SectionID === placement.SectionID);
                if (definition) oldSectionKeys.add(definition.SectionName);
                break;
              }
              seen.add(ancestor);
              ancestor = oldLayouts.get(ancestor)?.ParentLayoutID ?? null;
            }
          }
        }
        result.ToolbarActions.push(...(previous?.ToolbarActions.filter((action) => action.ChildTabId === childID && action.SectionId !== '' && !oldSectionKeys.has(action.SectionId)) ?? []));
        appendSections(child.sections, table, childID, page);
      }
    }
  }
  result.AppColumns.DbColumns = [...columns].map(([ColumnID, TableID]) => ({ ColumnID, TableID }));
  // Hidden database overrides are distinct from visible quick-action placement.
  // Preserve them through a normal save unless that action was explicitly made visible.
  const visibilityScopes = new Set<string>();
  for (const action of previous?.ToolbarActions ?? []) {
    if (action.IsVisible !== false || !result.AppTabs.ChildTabs.some(tab => tab.TabID === action.ChildTabId) ||
      action.SectionId !== '' && !result.AppSections.some(section => section.SectionName === action.SectionId) ||
      result.ToolbarActions.some(row => row.ChildTabId === action.ChildTabId && row.SectionId === action.SectionId && row.ActionId === action.ActionId)) continue;
    result.ToolbarActions.push({ ...action });
    visibilityScopes.add(JSON.stringify([action.ChildTabId, action.SectionId]));
  }
  const scopeOrder = new Map<string, number>();
  result.ToolbarActions = result.ToolbarActions.map(action => {
    const scope = JSON.stringify([action.ChildTabId, action.SectionId]);
    if (!visibilityScopes.has(scope)) return action;
    const order = scopeOrder.get(scope) ?? 0;
    scopeOrder.set(scope, order + 1);
    return { ...action, ActionOrder: order };
  });
  return result;
}
