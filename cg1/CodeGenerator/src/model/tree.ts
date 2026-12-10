/* =========================================================================
   Immutable tree operations: lookups, updates, inserts, ordering, layout.
   ========================================================================= */

import type {
  AnyNode,
  ChildNode,
  ControlNode,
  Doc,
  LocateEntry,
  NodePatch,
  PageNode,
  SectionNode,
  TabNode,
} from '../types/model';
import { GRID_COLS, clampInt, freeIndex, sortByIndex } from './helpers';
import { editedGridPlacement, findGridSpace, gridOverlap, gridPlacement, snapColumnSpan } from './grid';
import type { GridPlacement } from './grid';

/* -------------------------------- lookups -------------------------------- */

/** A page has a tab control when the flag is set (or old docs already have tabs). */
export function pageHasTabControl(page: PageNode | null | undefined): boolean {
  if (!page) return false;
  if (typeof page.tabControl === 'boolean') return page.tabControl;
  return (page.tabs || []).length > 0;
}

export function locate(doc: Doc, id: string, preferredPageId?: string | null): LocateEntry | null {
  const pages = [...(doc.pages || [])];
  if (preferredPageId) {
    const preferred = pages.find((page) => page.id === preferredPageId);
    if (preferred) {
      pages.splice(0, pages.length, preferred, ...pages.filter((page) => page.id !== preferredPageId));
    }
  }
  for (const page of pages) {
    if (page.id === id) return { kind: 'Page', page, node: page };
    for (const section of page.sections ?? []) {
      if (section.id === id) return { kind: 'Section', page, section, node: section };
      for (const control of section.controls) {
        if (control.id === id) return { kind: 'Control', page, section, control, node: control };
      }
    }
    for (const tab of page.tabs || []) {
      if (tab.id === id) return { kind: 'Tab', page, tab, node: tab };
      for (const child of tab.children || []) {
        if (child.id === id) return { kind: 'Child', page, tab, child, node: child };
        for (const section of child.sections || []) {
          if (section.id === id) {
            return { kind: 'Section', page, tab, child, section, node: section };
          }
          for (const control of section.controls || []) {
            if (control.id === id) {
              return { kind: 'Control', page, tab, child, section, control, node: control };
            }
          }
        }
      }
    }
  }
  return null;
}

/* -------------------------------- updates -------------------------------- */

export function updateNode(
  doc: Doc,
  id: string,
  patch: NodePatch | ((node: AnyNode) => NodePatch)
): Doc {
  const update = (node: AnyNode): AnyNode => {
    if (node.id === id) {
      const extra = typeof patch === 'function' ? patch(node) : patch;
      return { ...node, ...extra } as AnyNode;
    }
    switch (node.type) {
      case 'Page':
        return { ...node, tabs: node.tabs.map(update) as TabNode[], sections: node.sections?.map(update) as SectionNode[] | undefined };
      case 'Tab':
        return { ...node, children: node.children.map(update) as ChildNode[] };
      case 'Child':
        return { ...node, sections: node.sections.map(update) as SectionNode[] };
      case 'Section':
        return { ...node, controls: node.controls.map(update) as ControlNode[] };
      default:
        return node;
    }
  };

  return { ...doc, pages: doc.pages.map((page) => update(page) as PageNode) };
}

export function removeNode(doc: Doc, id: string): Doc {
  const deleted = locate(doc, id);
  const remove = (list: AnyNode[]): AnyNode[] =>
    list
      .filter((node) => node.id !== id)
      .map((node) => {
        switch (node.type) {
          case 'Page':
            return { ...node, tabs: remove(node.tabs) as TabNode[], sections: node.sections ? remove(node.sections) as SectionNode[] : undefined };
          case 'Tab':
            return { ...node, children: remove(node.children) as ChildNode[] };
          case 'Child':
            return { ...node, sections: remove(node.sections) as SectionNode[] };
          case 'Section':
            return { ...node, controls: remove(node.controls) as ControlNode[] };
          default:
            return node;
        }
      });

  /* Compact index values so ordering stays gap-free. */
  const pages = (remove(doc.pages) as PageNode[]).map((page) => ({
    ...page,
    tabs: sortByIndex(page.tabs).map((tab, tabIndex) => ({
      ...tab,
      index: tabIndex,
      children: sortByIndex(tab.children).map((child, childIndex) => ({
        ...child,
        index: childIndex,
        sections: sortByIndex(child.sections).map((section, sectionIndex) => ({
          ...section,
          index: sectionIndex,
          controls: sortByIndex(section.controls).map((control, controlIndex) => ({
            ...control,
            index: controlIndex,
          })),
        })),
      })),
    })),
  }));

  const next = { ...doc, pages };
  if (deleted?.kind === 'Section' && deleted.section) {
    const section = deleted.section;
    return updateNode(next, deleted.child?.id ?? deleted.page.id, (node) => ({
      sections: compactAfterDeletion((node as ChildNode).sections ?? [], section, deleted.page.layoutUnits ?? GRID_COLS),
    }));
  }
  if (deleted?.kind === 'Control' && deleted.section && deleted.control) {
    const control = deleted.control;
    return updateNode(next, deleted.section.id, (node) => {
      const section = node as SectionNode;
      const cols = sectionColumns(section);
      const controls = compactAfterDeletion(section.controls, control, cols);
      return {
        controls,
        ...(section.autoHeight
          ? { rowSpan: sectionRowSpanForControls(controls, cols) }
          : {}),
      };
    });
  }
  return next;
}

/* -------------------------------- inserts -------------------------------- */

export function insertTab(doc: Doc, pageId: string, tab: TabNode): Doc {
  return updateNode(doc, pageId, (node) => {
    const page = node as PageNode;
    const tabs = [...(page.tabs || [])];
    tabs.push({ ...tab, index: freeIndex(tabs, tab.index) });
    return { tabs };
  });
}

export function insertTabs(doc: Doc, pageId: string, tabsToAdd: TabNode[]): Doc {
  return updateNode(doc, pageId, (node) => {
    const page = node as PageNode;
    const existing = [...(page.tabs || [])];
    const added: TabNode[] = [];
    tabsToAdd.forEach((tab) => {
      added.push({ ...tab, index: freeIndex([...existing, ...added], tab.index) });
    });
    return { tabs: [...existing, ...added] };
  });
}

export function insertChild(doc: Doc, tabId: string, child: ChildNode): Doc {
  return updateNode(doc, tabId, (node) => {
    const tab = node as TabNode;
    const children = [...(tab.children || [])];
    children.push({ ...child, tabId, index: freeIndex(children, child.index) });
    return { children };
  });
}

/** Effective inner column count of a section (8 unless the section says otherwise). */
export function sectionColumns(section: Pick<SectionNode, 'columns'> | null | undefined): number {
  const raw = Number(section?.columns ?? GRID_COLS);
  return Math.max(1, Math.min(12, Number.isFinite(raw) ? Math.round(raw) : GRID_COLS));
}

export function nextSectionPlacement(sections: SectionNode[] = [], cols = GRID_COLS): GridPlacement {
  return findGridSpace(
    { row: 0, col: 0, colSpan: 4, rowSpan: 1 },
    sections.map((section) => gridPlacement(section, cols)), cols
  );
}

function byGridPosition(a: GridPlacement, b: GridPlacement): number {
  return a.row - b.row || a.col - b.col;
}

function compactAfterDeletion<T extends SectionNode | ControlNode>(
  items: T[],
  deleted: T,
  cols = GRID_COLS
): T[] {
  const start = gridPlacement(deleted, cols);
  const sorted = [...items].sort(byGridPosition);
  const stationary = sorted.filter(
    (item) => item.locked || byGridPosition(gridPlacement(item, cols), start) < 0
  );
  const occupied = stationary.map((item) => gridPlacement(item, cols));
  const compacted = sorted.map((item) => {
    if (stationary.includes(item)) return item;
    const position = findGridSpace(
      { ...gridPlacement(item, cols), row: start.row, col: start.col },
      occupied,
      cols
    );
    occupied.push(position);
    return { ...item, ...position };
  });
  return indexByPosition(compacted);
}

function placeAmong<T extends SectionNode | ControlNode>(
  items: T[],
  item: T,
  patch: NodePatch,
  cols = GRID_COLS
): T[] | null {
  const placement = editedGridPlacement(item, patch, cols);
  const siblings = sortByIndex(items).filter((sibling) => sibling.id !== item.id);
  const displaced = siblings.filter((item) => gridOverlap(placement, gridPlacement(item, cols)));
  if (displaced.some((item) => item.locked)) return null;

  const occupied = [
    placement,
    ...siblings.filter((item) => !displaced.includes(item)).map((item) => gridPlacement(item, cols)),
  ];
  const positions = new Map([[item.id, placement]]);
  for (const item of displaced) {
    const position = findGridSpace({ ...gridPlacement(item, cols), col: 0 }, occupied, cols);
    occupied.push(position);
    positions.set(item.id, position);
  }

  const updated = items.some((node) => node.id === item.id) ? items : [...items, item];
  return updated.map((node) => {
    const position = positions.get(node.id);
    return position ? { ...node, ...position } : node;
  });
}

export function placeSection(doc: Doc, id: string, patch: NodePatch, reorder = false): Doc {
  const entry = locate(doc, id);
  const section = entry?.section;
  if (entry?.kind !== 'Section' || !section || section.locked) return doc;
  const sections = placeAmong(entry.child?.sections ?? entry.page.sections ?? [], section, patch, entry.page.layoutUnits ?? GRID_COLS);
  if (!sections) return doc;
  const manualHeight = patch.rowSpan !== undefined && patch.rowSpan !== section.rowSpan;
  let next = updateNode(doc, entry.child?.id ?? entry.page.id, {
    sections: reorder ? indexByPosition(sections) : sections,
  });
  if (manualHeight) next = updateNode(next, id, { autoHeight: false });
  return next;
}

function indexByPosition<T extends SectionNode | ControlNode>(items: T[]): T[] {
  return [...items].sort(byGridPosition).map((item, index) => ({ ...item, index }));
}

export function placeControl(doc: Doc, id: string, patch: NodePatch): Doc {
  const entry = locate(doc, id);
  const control = entry?.control;
  const section = entry?.section;
  if (!control || !section || control.locked || section.locked) return doc;

  const cols = sectionColumns(section);
  const position = editedGridPlacement(control, patch, cols);
  if (position.row === control.row && position.col === control.col &&
      position.rowSpan === control.rowSpan && position.colSpan === control.colSpan) return doc;
  const controls = placeAmong(section.controls, control, position, cols);
  if (!controls) return doc;
  return updateNode(doc, section.id, {
    controls,
    ...(section.autoHeight ? { rowSpan: sectionRowSpanForControls(controls, cols) } : {}),
  });
}

export function moveControlTo(doc: Doc, id: string, sectionId: string, row: number, col: number): Doc {
  const source = locate(doc, id);
  const target = locate(doc, sectionId);
  if (source?.kind !== 'Control' || target?.kind !== 'Section' || (source.child?.id ?? source.page.id) !== (target.child?.id ?? target.page.id)) return doc;
  const { control, section: from } = source;
  const to = target.section;
  if (!control || !from || !to || control.locked || from.locked || to.locked || source.child?.locked) return doc;
  if (from.id !== to.id && to.controls.some((item) => item.table === control.table && item.field === control.field)) return doc;
  const cols = sectionColumns(to);
  const controls = placeAmong(to.controls, control, { row, col, ...(from.id !== to.id && sectionColumns(from) !== cols ? { colSpan: snapColumnSpan(control.colSpan, cols) } : {}) }, cols);
  if (!controls) return doc;
  const next = updateNode(doc, to.id, controlLayoutPatch(to, indexByPosition(controls)));
  if (from.id === to.id) return next;
  const remaining = compactAfterDeletion(
    from.controls.filter((item) => item.id !== id),
    control,
    sectionColumns(from)
  );
  return updateNode(next, from.id, controlLayoutPatch(from, remaining));
}

function controlLayoutPatch(section: SectionNode, controls: ControlNode[]): NodePatch {
  return {
    controls,
    ...(section.autoHeight
      ? { rowSpan: sectionRowSpanForControls(controls, sectionColumns(section)) }
      : {}),
  };
}

/** Move several controls together, keeping their relative row/column offsets. */
export function moveControlsTo(
  doc: Doc,
  ids: string[],
  sectionId: string,
  row: number,
  col: number
): Doc {
  const unique = [...new Set(ids)];
  if (!unique.length) return doc;
  const sources = unique.map((id) => locate(doc, id));
  if (sources.some((entry) => entry?.kind !== 'Control' || !entry.control || !entry.section ||
      entry.control.locked || entry.section.locked)) return doc;
  const target = locate(doc, sectionId);
  if (target?.kind !== 'Section' || !target.section || target.section.locked || target.child?.locked) return doc;
  if (sources.some((entry) => (entry?.child?.id ?? entry?.page.id) !== (target.child?.id ?? target.page.id))) return doc;

  const to = target.section;
  const cols = sectionColumns(to);
  const primary = sources[0]!;
  const origin = primary.control!;
  const items = sources.map((entry) => ({
    id: entry!.node.id,
    control: entry!.control!,
    fromId: entry!.section!.id,
    dRow: (entry!.control!.row ?? 0) - (origin.row ?? 0),
    dCol: (entry!.control!.col ?? 0) - (origin.col ?? 0),
  }));
  const fields = new Set(to.controls
    .filter((control) => !unique.includes(control.id))
    .map((control) => JSON.stringify([control.table, control.field])));
  for (const { control, fromId } of items) {
    if (fromId !== to.id) continue;
    fields.add(JSON.stringify([control.table, control.field]));
  }
  for (const { control, fromId } of items) {
    if (fromId === to.id) continue;
    const field = JSON.stringify([control.table, control.field]);
    if (fields.has(field)) return doc;
    fields.add(field);
  }

  // Remove every selected control from its current section before re-adding.
  let next = doc;
  const fromIds = [...new Set(items.map((item) => item.fromId))];
  for (const fromId of fromIds) {
    const from = locate(next, fromId)?.section;
    if (!from) continue;
    const moved = items.filter((item) => item.fromId === fromId);
    const remaining = from.controls.filter((control) => !unique.includes(control.id));
    const compacted = compactAfterDeletion(remaining, moved[0].control, sectionColumns(from));
    next = updateNode(next, fromId, controlLayoutPatch(from, compacted));
  }

  const targetNow = locate(next, sectionId)?.section;
  if (!targetNow) return doc;
  let controls = [...targetNow.controls];
  const ordered = [...items].sort((a, b) => a.dRow - b.dRow || a.dCol - b.dCol);
  for (const item of ordered) {
    const sourceSection = locate(doc, item.fromId)?.section;
    const span = sourceSection && sectionColumns(sourceSection) === cols
      ? clampInt(item.control.colSpan, 1, cols) : snapColumnSpan(item.control.colSpan, cols);
    const placeRow = Math.max(0, row + item.dRow);
    const placeCol = clampInt(col + item.dCol, 0, cols - span);
    const placed = placeAmong(
      controls,
      { ...item.control, row: placeRow, col: placeCol, colSpan: span },
      { row: placeRow, col: placeCol },
      cols
    );
    if (!placed) return doc;
    controls = placed;
  }
  return updateNode(next, sectionId, controlLayoutPatch(to, indexByPosition(controls)));
}

/* Pixel metrics from app.css, used to size sections to their controls. */
const SECTION_ROW_PX = 110;
const SECTION_ROW_GAP_PX = 6;
const CONTROL_ROW_PX = 20;
const CONTROL_ROW_GAP_PX = 4;
const SECTION_CHROME_PX = 30;

/** Number of control rows once controls wrap at the section's column count. */
export function controlRowCount(controls: ControlNode[] = [], cols = GRID_COLS): number {
  return controls.reduce((rows, control) => {
    const { row, rowSpan } = gridPlacement(control, cols);
    return Math.max(rows, row + rowSpan);
  }, 1);
}

/** rowSpan needed so a section shows every control without inner scrolling. */
export function sectionRowSpanForControls(controls: ControlNode[] = [], cols = GRID_COLS): number {
  const rows = controlRowCount(controls, cols);
  const needed = SECTION_CHROME_PX + rows * CONTROL_ROW_PX +
    Math.max(0, rows - 1) * CONTROL_ROW_GAP_PX;
  return Math.max(1, Math.ceil((needed + SECTION_ROW_GAP_PX) / (SECTION_ROW_PX + SECTION_ROW_GAP_PX)));
}

export function nextControlPlacement(controls: ControlNode[] = [], cols = GRID_COLS): {
  row: number;
  col: number;
  colSpan: number;
  rowSpan: number;
} {
  const width = Math.max(1, cols);
  const colSpan = Math.min(4, width);
  let row = 0;
  let col = 0;
  for (const control of sortByIndex(controls)) {
    const span = Math.min(width, Math.max(1, Number(control.colSpan) || colSpan));
    if (col + span > width) {
      row += 1;
      col = 0;
    }
    col += span;
    if (col >= width) {
      col = 0;
      row += 1;
    }
  }
  return findGridSpace(
    { row, col, colSpan, rowSpan: 1 },
    controls.map((control) => gridPlacement(control, width)),
    width
  );
}

export function insertSection(doc: Doc, childId: string, section: SectionNode): Doc {
  return updateNode(doc, childId, (node) => {
    const child = node as ChildNode;
    const sections = [...(child.sections || [])];
    const place = nextSectionPlacement(sections, locate(doc, childId)?.page.layoutUnits ?? GRID_COLS);
    sections.push({ ...section, ...place, index: freeIndex(sections, section.index) });
    return { sections };
  });
}

export function insertControl(doc: Doc, sectionId: string, control: ControlNode): Doc {
  return updateNode(doc, sectionId, (node) => {
    const section = node as SectionNode;
    const cols = sectionColumns(section);
    const controls = [...(section.controls || [])];
    const place = nextControlPlacement(controls, cols);
    controls.push({ ...control, ...place, index: freeIndex(controls, control.index) });
    return {
      controls,
      ...(section.autoHeight ? { rowSpan: sectionRowSpanForControls(controls, cols) } : {}),
    };
  });
}

/* -------------------------------- ordering -------------------------------- */

function siblingList(doc: Doc, entry: LocateEntry): AnyNode[] {
  if (entry.kind === 'Page') return doc.pages;
  if (entry.kind === 'Tab') return entry.page.tabs || [];
  if (entry.kind === 'Child') return entry.tab?.children || [];
  if (entry.kind === 'Section') return entry.child?.sections || entry.page.sections || [];
  return entry.section?.controls || [];
}

export function moveNodeIndex(doc: Doc, id: string, dir: number): Doc {
  const entry = locate(doc, id);
  if (!entry) return doc;
  const list = sortByIndex(siblingList(doc, entry));
  const index = list.findIndex((node) => node.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= list.length) return doc;

  const swapped = [...list];
  [swapped[index], swapped[next]] = [swapped[next], swapped[index]];

  let output = doc;
  swapped.forEach((node, position) => {
    output = updateNode(output, node.id, { index: position });
  });
  if (entry.kind === 'Control' && entry.section) {
    const sectionId = entry.section.id;
    output = updateNode(output, sectionId, (node) => reflowControlsPatch(node as SectionNode));
  }
  return output;
}

/** Re-flow a section's controls so their grid order matches their index order. */
function reflowControlsPatch(section: SectionNode): NodePatch {
  const cols = sectionColumns(section);
  const ordered = sortByIndex(section.controls || []);
  const occupied = ordered
    .filter((control) => control.locked)
    .map((control) => gridPlacement(control, cols));
  const controls = ordered.map((control) => {
    if (control.locked) return control;
    const position = findGridSpace(
      { ...gridPlacement(control, cols), row: 0, col: 0 },
      occupied,
      cols
    );
    occupied.push(position);
    return { ...control, ...position };
  });
  return {
    controls,
    ...(section.autoHeight
      ? { rowSpan: sectionRowSpanForControls(controls, cols) }
      : {}),
  };
}

/** Move several siblings one step together, keeping their relative order. */
export function moveNodesIndex(doc: Doc, ids: string[], dir: number): Doc {
  if (!ids.length) return doc;
  const entry = locate(doc, ids[0]);
  if (!entry) return doc;
  const list = sortByIndex(siblingList(doc, entry));
  const selected = new Set(ids);
  const positions = list
    .map((node, position) => (selected.has(node.id) ? position : -1))
    .filter((position) => position >= 0);
  if (!positions.length) return doc;

  const next = [...list];
  let moved = false;
  const order = dir < 0 ? positions : [...positions].reverse();
  for (const position of order) {
    const target = position + dir;
    if (target < 0 || target >= next.length) continue;
    if (selected.has(next[target].id)) continue;
    [next[position], next[target]] = [next[target], next[position]];
    moved = true;
  }
  if (!moved) return doc;

  let output = doc;
  next.forEach((node, position) => {
    output = updateNode(output, node.id, { index: position });
  });
  if (entry.kind === 'Control' && entry.section) {
    const sectionId = entry.section.id;
    output = updateNode(output, sectionId, (node) => reflowControlsPatch(node as SectionNode));
  }
  return output;
}

export function setNodeIndex(doc: Doc, id: string, value: number): Doc {
  const entry = locate(doc, id);
  if (!entry) return doc;
  const list = sortByIndex(siblingList(doc, entry));
  const others = list.filter((node) => node.id !== id);
  const position = clampInt(value, 0, others.length, 0);
  others.splice(position, 0, entry.node);

  let output = doc;
  others.forEach((node, index) => {
    output = updateNode(output, node.id, { index });
  });
  if (entry.kind === 'Control' && entry.section) {
    const sectionId = entry.section.id;
    output = updateNode(output, sectionId, (node) => reflowControlsPatch(node as SectionNode));
  }
  return output;
}

export function movePage(doc: Doc, id: string, dir: number): Doc {
  const index = (doc.pages || []).findIndex((page) => page.id === id);
  const next = index + dir;
  if (index < 0 || next < 0 || next >= doc.pages.length) return doc;
  const pages = [...doc.pages];
  [pages[index], pages[next]] = [pages[next], pages[index]];
  return { ...doc, pages };
}

/* Re-flow sections on the 8-column canvas and controls inside each section. */
export function autoLayout(doc: Doc): Doc {
  const layoutChild = <T extends ChildNode | PageNode>(child: T, width: number): T => {
    if (child.locked || !child.sections) return child;
    const ordered = sortByIndex(child.sections);
    const occupied = ordered.filter((section) => section.locked).map((section) => gridPlacement(section, width));
    const sections = ordered.map((section) => {
      if (section.locked) return section;
      const cols = sectionColumns(section);
      const orderedControls = sortByIndex(section.controls);
      const occupiedControls = orderedControls
        .filter((control) => control.locked)
        .map((control) => gridPlacement(control, cols));
      const controls = orderedControls.map((control) => {
        if (control.locked) return control;
        const position = findGridSpace(
          { ...gridPlacement(control, cols), row: 0, col: 0 },
          occupiedControls,
          cols
        );
        occupiedControls.push(position);
        return { ...control, ...position };
      });
      const rowSpan = section.autoHeight ? sectionRowSpanForControls(controls, cols) : section.rowSpan;
      const placement = findGridSpace({ ...gridPlacement({ ...section, rowSpan }, width), row: 0, col: 0 }, occupied, width);
      occupied.push(placement);
      return { ...section, ...placement, controls };
    });
    return { ...child, sections };
  };

  return {
    ...doc,
    pages: (doc.pages || []).map((page) => page.locked ? page : ({
      ...layoutChild(page, page.layoutUnits ?? GRID_COLS),
      tabs: (page.tabs || []).map((tab) => tab.locked ? tab : ({
        ...tab,
        children: (tab.children || []).map((child) => layoutChild(child, page.layoutUnits ?? GRID_COLS)),
      })),
    })),
  };
}
