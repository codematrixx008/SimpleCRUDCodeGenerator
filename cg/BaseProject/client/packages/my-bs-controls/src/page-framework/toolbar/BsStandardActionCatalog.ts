import type { BsToolbarAction } from '../../components/controls/customcomponent/BsActionToolbar/BsActionTypes';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  Columns3,
  Download,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  Filter,
  FilterX,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Save,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';

/** Stable database-ready IDs for Page Top and Section Grid toolbar actions, not row commands.
 * Legacy SmartOffice IDs 4-6 and 13 are intentionally reserved. */
export enum ActionId {
  Add = 1,
  Edit = 2,
  Delete = 3,
  Search = 8,
  Save = 9,
  Cancel = 10,
  Previous = 11,
  Forward = 12,
  Filter = 14,
  Sort = 15,
  ExportCsv = 16,
  ExportXls = 17,
  ChooseColumns = 101,
  Settings = 102,
  Print = 103,
  Refresh = 104,
  BackToList = 105,
  AdvancedFilter = 106,
  ExportJson = 107,
  ExportXlsx = 108,
  ExportPdf = 109,
  ExportOptions = 110,
  Detail = 111,
}

type ActionDefaults = Pick<BsToolbarAction, 'label' | 'icon'> &
  Pick<Partial<BsToolbarAction>, 'quickOrder'>;

/** Filter has one stable action ID but two distinct registered behaviors. */
export const BS_GRID_FILTER_ICONS = {
  summary: Filter,
  clear: FilterX,
} as const;

/** One source of display defaults. Page/grid hooks supply only live state and handlers. */
export const BS_STANDARD_ACTIONS: Readonly<Record<ActionId, ActionDefaults>> = {
  [ActionId.Add]: { label: 'Add record', icon: Plus, quickOrder: 0 },
  [ActionId.Detail]: { label: 'Detail', icon: FileText, quickOrder: 1 },
  [ActionId.Edit]: { label: 'Edit selected', icon: Pencil, quickOrder: 1 },
  [ActionId.Delete]: { label: 'Delete selected', icon: Trash2, quickOrder: 2 },
  [ActionId.Search]: { label: 'Search rows', icon: Search, quickOrder: 0 },
  [ActionId.Save]: { label: 'Save', icon: Save, quickOrder: 0 },
  [ActionId.Cancel]: { label: 'Cancel', icon: X },
  [ActionId.Previous]: { label: 'Previous', icon: ArrowLeft },
  [ActionId.Forward]: { label: 'Forward', icon: ArrowRight },
  // Current grid Filter clears applied filters; its handler is intentionally unchanged.
  [ActionId.Filter]: { label: 'Clear filters', icon: BS_GRID_FILTER_ICONS.clear, quickOrder: 3 },
  [ActionId.Sort]: { label: 'Sorting', icon: ArrowUpDown, quickOrder: 4 },
  [ActionId.ExportCsv]: { label: 'Export CSV', icon: FileDown },
  [ActionId.ExportXls]: { label: 'Export Excel XML (.xls)', icon: FileSpreadsheet },
  [ActionId.ChooseColumns]: { label: 'Choose Grid Columns', icon: Columns3, quickOrder: 5 },
  [ActionId.Settings]: { label: 'Grid settings', icon: Settings, quickOrder: 6 },
  [ActionId.Print]: { label: 'Print', icon: Printer },
  [ActionId.Refresh]: { label: 'Refresh', icon: RefreshCw },
  [ActionId.BackToList]: { label: 'Back to List', icon: ArrowLeft, quickOrder: 1 },
  [ActionId.AdvancedFilter]: { label: 'Advanced filters', icon: SlidersHorizontal },
  [ActionId.ExportJson]: { label: 'Export JSON', icon: FileJson },
  [ActionId.ExportXlsx]: { label: 'Export Excel', icon: FileSpreadsheet, quickOrder: 8 },
  [ActionId.ExportPdf]: { label: 'Export PDF', icon: FileText, quickOrder: 9 },
  [ActionId.ExportOptions]: { label: 'Export…', icon: Download, quickOrder: 10 },
};

/** Apply central presentation defaults; caller overrides only page-specific values. */
export function bsStandardAction(
  id: ActionId,
  overrides: Omit<Partial<BsToolbarAction>, 'id'> & Pick<BsToolbarAction, 'onClick'>,
): BsToolbarAction {
  return { ...BS_STANDARD_ACTIONS[id], labelKey: overrides.label === undefined ? `actions.${id}` : undefined, ...overrides, id };
}

/** Bad DB/config IDs never become executable actions. Keep the caller's ID order. */
export function bsValidActionIds(ids: readonly number[]): ActionId[] {
  const seen = new Set<number>();
  const valid: ActionId[] = [];
  for (const id of ids) {
    if (!Number.isSafeInteger(id) || id <= 0 || !(id in BS_STANDARD_ACTIONS) || seen.has(id)) {
      if (typeof console !== 'undefined') console.warn(`Unknown or duplicate toolbar ActionId: ${id}`);
      continue;
    }
    seen.add(id);
    valid.push(id as ActionId);
  }
  return valid;
}
