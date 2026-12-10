import type { AnyNode, Doc, LayoutNode } from '../types/model';
import type {
  DesignerIdentityMap,
  DesignerLayoutIdentity,
  DesignerLayoutMapping,
  DesignerLayoutProjection,
  DesignerLayoutSettings,
  DesignerLayoutType,
} from '../models/designer/DesignerLayoutContract';
import { GRID_COLS, sortByIndex } from './helpers';
import { sectionColumns } from './tree';
import { effectiveRootKind, isRootKind, presentationDefaults } from './designerRootRules';

function geometry(node: LayoutNode) {
  return {
    RowNo: node.row + 1,
    ColumnNo: node.col + 1,
    RowSpan: node.rowSpan,
    ColSpan: node.colSpan,
  };
}

/** Build a relational layout projection without modifying the working document. */
export function serializeDesignerLayouts(
  doc: Doc,
  persisted: DesignerIdentityMap = {},
): DesignerLayoutProjection {
  const projection: DesignerLayoutProjection = {
    AppLayoutMappings: [],
    AppLayoutProperties: [],
  };
  const nodeKeys = new Set<string>();
  const layoutIds = new Set<number>();
  let temporaryId = 0;

  function identity(node: AnyNode, hasEntity: boolean): DesignerLayoutIdentity {
    if (nodeKeys.has(node.id)) {
      throw new Error(`Duplicate Designer node: ${node.id}`);
    }
    nodeKeys.add(node.id);

    const existing = persisted[node.id];
    const next = existing ?? {
      layoutId: --temporaryId,
      entityId: hasEntity ? --temporaryId : null,
    };
    if (existing && (
      !Number.isInteger(next.layoutId) || next.layoutId <= 0 ||
      (hasEntity && (!Number.isInteger(next.entityId) || (next.entityId ?? 0) <= 0)) ||
      (!hasEntity && next.entityId !== null)
    )) {
      throw new Error(`Invalid persisted identity for ${node.id}.`);
    }
    if (layoutIds.has(next.layoutId)) {
      throw new Error(`Duplicate LayoutID: ${next.layoutId}`);
    }
    layoutIds.add(next.layoutId);
    return next;
  }

  function append(
    node: AnyNode,
    layoutType: DesignerLayoutType,
    parentId: number | null,
    settings: DesignerLayoutSettings,
    position: number,
  ): DesignerLayoutMapping {
    const hasEntity = isRootKind(layoutType) || layoutType === 'Tab' || layoutType === 'Section';
    const ids = identity(node, hasEntity);
    const row: DesignerLayoutMapping = {
      ClientKey: node.id,
      LayoutID: ids.layoutId,
      LayoutType: layoutType,
      ParentLayoutID: parentId,
      PageID: isRootKind(layoutType) ? ids.entityId : null,
      TabID: layoutType === 'Tab' ? ids.entityId : null,
      SectionID: layoutType === 'Section' ? ids.entityId : null,
      ColumnID: node.type === 'Control' && layoutType === 'Control' ? node.columnId ?? null : null,
      PositionIndex: position,
      RowNo: null,
      ColumnNo: null,
      RowSpan: null,
      ColSpan: null,
      ...(node.type === 'Section' || node.type === 'Control' ? geometry(node) : {}),
    };
    projection.AppLayoutMappings.push(row);
    projection.AppLayoutProperties.push({ LayoutID: row.LayoutID, Settings: settings });
    return row;
  }

  function appendSections(sections: import('../types/model').SectionNode[], parentId: number) {
    for (const [sectionIndex, section] of sortByIndex(sections).entries()) {
      const sectionLayout = append(section, 'Section', parentId, {
        SectionColumns: sectionColumns(section),
        AutoHeight: section.autoHeight,
        MenuButtons: section.menuButtons,
        GridReferenceOnly: section.gridSettings?.referenceOnly ?? false,
        Locked: section.locked,
      }, sectionIndex);

      for (const [controlIndex, control] of sortByIndex(section.controls).entries()) {
        const bound = control.columnId != null;
        if (bound && !doc.schemas.tables.tables.some((table) =>
          table.id === control.tableId && table.columns.some((column) => column.id === control.columnId)
        )) {
          throw new Error(`Control ${control.name} references an unregistered database column.`);
        }
        append(control, bound ? 'Control' : 'CustomControl', sectionLayout.LayoutID, {
          Locked: control.locked,
          Label: control.label,
          CustomControl: bound ? undefined : {
            name: control.name,
            table: control.table,
            field: control.field,
            dataType: control.dataType,
          },
        }, controlIndex);
      }
    }
  }

  for (const [pageIndex, page] of doc.pages.entries()) {
    const kind = effectiveRootKind(page);
    if (!kind) throw new Error('Select a root component before Final Save.');
    if (kind === 'Page' && !page.tabs.length) {
      throw new Error('A Page requires at least one Parent Tab. Add a TabControl before Final Save.');
    }
    if (page.sections?.length && (kind === 'Page' || page.tabs.length || page.tabControl)) {
      throw new Error('Direct sections cannot be mixed with tabs.');
    }
    const pageLayout = append(page, kind, null, {
      DesignPurpose: page.purpose,
      Presentation: presentationDefaults(page),
      LayoutUnits: page.layoutUnits ?? GRID_COLS,
      TabControl: page.tabControl ?? false,
      Locked: page.locked,
    }, pageIndex);

    if (kind !== 'Page') appendSections(page.sections ?? [], pageLayout.LayoutID);

    for (const [tabIndex, tab] of sortByIndex(page.tabs).entries()) {
      const tabLayout = append(tab, 'Tab', pageLayout.LayoutID, {
        TableID: tab.tableId,
        Locked: tab.locked,
      }, tabIndex);

      for (const [childIndex, child] of sortByIndex(tab.children).entries()) {
        const pageList = child.pageList;
        const childLayout = append(child, 'Tab', tabLayout.LayoutID, {
          Locked: child.locked,
          ChildTabType: child.childTabType ?? 'List',
          ShowMenuBar: child.showMenuBar,
          GridReferenceOnly: child.gridSettings?.referenceOnly ?? false,
          MenuButtons: child.menuButtons,
          PageList: pageList && {
            tableId: pageList.tableId ?? pageList.schema?.id,
            manual: pageList.manual,
            order: pageList.order,
            hidden: pageList.hidden,
          },
        }, childIndex);

        appendSections(child.sections, childLayout.LayoutID);
      }
    }
  }

  return projection;
}
