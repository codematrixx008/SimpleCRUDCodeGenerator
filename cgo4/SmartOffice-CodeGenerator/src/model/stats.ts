/* =========================================================================
   Statistics, table lookup and document validation.
   ========================================================================= */

import type {
  Doc,
  DocStats,
  PageNode,
  PageStats,
  TableSchemaItem,
} from '../types/model';
import { hasPageList } from './pageList';

export function pageStats(page: PageNode | null | undefined): PageStats {
  const stats: PageStats = { tabs: 0, children: 0, sections: 0, controls: 0 };
  if (!page) return stats;

  stats.sections = page.sections?.length ?? 0;
  stats.controls = (page.sections ?? []).reduce((sum, section) => sum + section.controls.length, 0);
  stats.tabs = (page.tabs || []).length;
  (page.tabs || []).forEach((tab) => {
    stats.children += (tab.children || []).length;
    (tab.children || []).forEach((child) => {
      stats.sections += (child.sections || []).length;
      (child.sections || []).forEach((section) => {
        stats.controls += (section.controls || []).length;
      });
    });
  });
  return stats;
}

export function docStats(doc: Doc): DocStats {
  const total: DocStats = {
    pages: (doc.pages || []).length,
    tabs: 0,
    children: 0,
    sections: 0,
    controls: 0,
  };
  (doc.pages || []).forEach((page) => {
    const stats = pageStats(page);
    total.tabs += stats.tabs;
    total.children += stats.children;
    total.sections += stats.sections;
    total.controls += stats.controls;
  });
  return total;
}

export function getTable(doc: Doc, name?: string | null): TableSchemaItem | null {
  const tables = doc.schemas?.tables?.tables || [];
  return name ? tables.find((table) => table.name === name) ?? null : tables[0] ?? null;
}

interface GridBox {
  row?: number;
  col?: number;
  rowSpan?: number;
  colSpan?: number;
}

function overlaps(list: GridBox[] = []): boolean {
  for (let i = 0; i < list.length; i += 1) {
    const a = list[i];
    const ax1 = Number(a.col) || 0;
    const ay1 = Number(a.row) || 0;
    const ax2 = ax1 + (Number(a.colSpan) || 1);
    const ay2 = ay1 + (Number(a.rowSpan) || 1);
    for (let j = i + 1; j < list.length; j += 1) {
      const b = list[j];
      const bx1 = Number(b.col) || 0;
      const by1 = Number(b.row) || 0;
      const bx2 = bx1 + (Number(b.colSpan) || 1);
      const by2 = by1 + (Number(b.rowSpan) || 1);
      if (ax1 < bx2 && ax2 > bx1 && ay1 < by2 && ay2 > by1) return true;
    }
  }
  return false;
}

export function validateDoc(doc: Doc): string[] {
  const warnings: string[] = [];

  if (!doc.pages || !doc.pages.length) {
    warnings.push('No pages yet. Use File → New Page.');
  }

  (doc.pages || []).forEach((page) => {
    if (page.rootKind === null) warnings.push(`Design “${page.name}” needs a root component.`);
    if (page.purpose && ['Main', 'AddEdit', 'Search', 'Lookup'].includes(page.purpose) && page.primaryTableId == null)
      warnings.push(`Design “${page.name}” needs a Primary Table.`);
    if (overlaps(page.sections ?? [])) warnings.push(`Design “${page.name}” has overlapping sections.`);
    for (const section of page.sections ?? []) {
      if (section.sectionType === 'Detail' && !section.controls.length) warnings.push(`Section “${section.name}” has no controls.`);
      if (overlaps(section.controls)) warnings.push(`Section “${section.name}” has overlapping controls.`);
    }
    if ((page.rootKind === undefined || page.rootKind === 'Page') && !(page.tabs || []).length) warnings.push(`Page “${page.name}” has no tabs.`);

    (page.tabs || []).forEach((tab) => {
      if (!(tab.children || []).length) warnings.push(`Tab “${tab.name}” has no child tabs.`);

      (tab.children || []).forEach((child) => {
        if (!(child.sections || []).length && !hasPageList(child)) {
          warnings.push(`Child tab “${child.name}” has no sections.`);
        }
        if (overlaps(child.sections || [])) {
          warnings.push(`Child tab “${child.name}” has overlapping sections.`);
        }

        (child.sections || []).forEach((section) => {
          if (!(section.controls || []).length) {
            warnings.push(`Section “${section.name}” has no controls.`);
          }
          if (overlaps(section.controls || [])) {
            warnings.push(`Section “${section.name}” has overlapping controls.`);
          }
        });
      });
    });
  });

  return warnings;
}
