/* =========================================================================
   Final save export — AppPages, AppTabs, AppSections, AppColumns and the
   FinalUISchema layout draft (JSON export only).
   ========================================================================= */

import type {
  AppChildTab,
  AppColumn,
  AppColumns,
  AppPage,
  AppSection,
  AppTab,
  AppTabs,
  Doc,
  ExportControlType,
  FinalUISchemaPayload,
  FinalUISchemaRow,
} from '../types/model';
import { sortByIndex } from './helpers';
import { sectionColumns } from './tree';

/* Numeric ids laid out in the same ranges the backend uses:
   Page 100+, Tab 1000+, ChildTab 2000+, Section 3000+, Control 4000+,
   Table 5000+ (for AppColumns.TableID). */
const ID_BASE: Record<ExportControlType | 'Table', number> = {
  Page: 100,
  Tab: 1000,
  ChildTab: 2000,
  Section: 3000,
  Control: 4000,
  Table: 5000,
};

export function buildFinalUISchema(doc: Doc): FinalUISchemaPayload {
  const appPages: AppPage[] = [];
  const appTabs: AppTab[] = [];
  const appChildTabs: AppChildTab[] = [];
  const appSections: AppSection[] = [];
  const dbColumns: AppColumn[] = [];
  const customColumns: AppColumn[] = [];
  const rows: FinalUISchemaRow[] = [];

  const usedIds = new Set<number>();
  const sequence: Record<string, number> = {
    Page: 0,
    Tab: 0,
    ChildTab: 0,
    Section: 0,
    Control: 0,
  };

  const nextId = (type: ExportControlType, schemaId?: number | null): number => {
    sequence[type] += 1;
    const preferred = Number(schemaId);
    let id =
      Number.isFinite(preferred) && preferred > 0
        ? Math.trunc(preferred)
        : ID_BASE[type] + sequence[type] - 1;
    while (usedIds.has(id)) id += 1;
    usedIds.add(id);
    return id;
  };

  const tableIdFor = (tableName: string): number => {
    const table = (doc.schemas?.tables?.tables || []).find(
      (t) => t.name === tableName || t.key === tableName
    );
    return table?.id ?? 0;
  };

  const span = (value: unknown): number => Math.max(1, Number(value) || 1);

  (doc.pages || []).forEach((page) => {
    const pageId = nextId('Page');
    appPages.push({ PageID: pageId, PageName: page.name });
    rows.push({
      PKID: null,
      CreatedOn: null,
      ModifiedOn: null,
      IsDeleted: false,
      ControlType: 'Page',
      PageID: pageId,
      TabID: null,
      ChildTabID: null,
      SectionID: null,
      ControlID: null,
      PositionIndex: null,
      RowNo: null,
      ColumnNo: null,
      RowSpan: null,
      ColSpan: null,
    });

    sortByIndex(page.tabs || []).forEach((tab, tabIndex) => {
      const tabId = nextId('Tab', tab.schemaId);
      const tabIndexValue = tab.index ?? tabIndex;
      appTabs.push({
        TabID: tabId,
        PageID: pageId,
        TabName: tab.name,
        TabIndex: tabIndexValue,
      });
      rows.push({
        PKID: null,
        CreatedOn: null,
        ModifiedOn: null,
        IsDeleted: false,
        ControlType: 'Tab',
        PageID: pageId,
        TabID: tabId,
        ChildTabID: null,
        SectionID: null,
        ControlID: null,
        PositionIndex: tabIndexValue + 1,
        RowNo: null,
        ColumnNo: null,
        RowSpan: null,
        ColSpan: null,
      });

      sortByIndex(tab.children || []).forEach((child, childIndex) => {
        const childId = nextId('ChildTab', child.schemaId);
        const childIndexValue = child.index ?? childIndex;
        appChildTabs.push({
          ChildTabID: childId,
          TabID: tabId,
          ChildTabName: child.name,
          ChildTabType: child.childTabType ?? 'List',
          ChildTabIndex: childIndexValue,
        });
        rows.push({
          PKID: null,
          CreatedOn: null,
          ModifiedOn: null,
          IsDeleted: false,
          ControlType: 'ChildTab',
          PageID: pageId,
          TabID: tabId,
          ChildTabID: childId,
          SectionID: null,
          ControlID: null,
          PositionIndex: childIndexValue + 1,
          RowNo: null,
          ColumnNo: null,
          RowSpan: null,
          ColSpan: null,
        });

        sortByIndex(child.sections || []).forEach((section, sectionIndex) => {
          const sectionId = nextId('Section', section.schemaId);
          const cols = sectionColumns(section);
          const rowNo = (section.row ?? 0) + 1;
          const colNo = (section.col ?? 0) + 1;
          const rowSpan = span(section.rowSpan);
          const colSpan = span(section.colSpan);
          const positionIndex = section.index ?? sectionIndex;
          appSections.push({
            SectionID: sectionId,
            ChildTabID: childId,
            SectionName: section.name,
            SectionType: section.sectionType || 'List',
            PositionIndex: positionIndex,
            RowNo: rowNo,
            ColumnNo: colNo,
            RowSpan: rowSpan,
            ColSpan: colSpan,
          });
          rows.push({
            PKID: null,
            CreatedOn: null,
            ModifiedOn: null,
            IsDeleted: false,
            ControlType: 'Section',
            PageID: pageId,
            TabID: tabId,
            ChildTabID: childId,
            SectionID: sectionId,
            ControlID: null,
            PositionIndex: positionIndex,
            RowNo: rowNo,
            ColumnNo: colNo,
            RowSpan: rowSpan,
            ColSpan: colSpan,
          });

          sortByIndex(section.controls || []).forEach((control, controlIndex) => {
            const controlId = nextId('Control');
            const cRowNo = (control.row ?? 0) + 1;
            const cColNo = (control.col ?? 0) + 1;
            const cRowSpan = span(control.rowSpan);
            const cColSpan = span(control.colSpan);
            const positionIndex = control.index ?? controlIndex;
            const tableId = control.tableId ?? tableIdFor(control.table);
            const columnId = control.columnId ?? (tableId > 0 ? control.schemaId ?? null : null);
            const column: AppColumn = {
              ColumnID: columnId ?? controlId,
              TableID: tableId,
              ColumnText: control.label || control.name,
            };
            if (tableId > 0 && columnId !== null) {
              if (!dbColumns.some((item) => item.ColumnID === columnId)) dbColumns.push(column);
            } else customColumns.push(column);
            rows.push({
              PKID: null,
              CreatedOn: null,
              ModifiedOn: null,
              IsDeleted: false,
              ControlType: 'Control',
              PageID: pageId,
              TabID: tabId,
              ChildTabID: childId,
              SectionID: sectionId,
              ControlID: controlId,
              ColumnID: columnId,
              PositionIndex: positionIndex,
              RowNo: cRowNo,
              ColumnNo: cColNo,
              RowSpan: cRowSpan,
              ColSpan: cColSpan,
            });
          });
        });
      });
    });
  });

  const appTabsObj: AppTabs = { Tabs: appTabs, ChildTabs: appChildTabs };
  const appColumns: AppColumns = { DbColumns: dbColumns, CustomColumns: customColumns };

  return {
    AppPages: appPages,
    AppTabs: appTabsObj,
    AppSections: appSections,
    AppColumns: appColumns,
    FinalUISchema: rows,
    Buttons: ['SaveDraft', 'FinalSave'],
  };
}
