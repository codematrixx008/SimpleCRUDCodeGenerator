import type { BsEnterpriseGridConfig } from './types';

/** Shared default for every BS grid, independent of its data adapter. */
export const BS_DEFAULT_COLUMN_WIDTH_MODE = 'stretch-last' as const;

/** Pure, display-only widths. Never use the stretched result to update saved grid state. */
export function bsResolveVisibleColumnWidths(
  columns: readonly {id: string; width: number; minWidth?: number}[],
  viewportWidth: number,
  selectionWidth: number,
  mode: NonNullable<BsEnterpriseGridConfig['columnWidthMode']> = BS_DEFAULT_COLUMN_WIDTH_MODE,
): Record<string, number> {
  const widths: Record<string, number> = Object.fromEntries(
    columns.map(column => [column.id, Math.max(column.minWidth ?? 0, column.width)]),
  );
  if (mode === 'fixed' || columns.length === 0 || viewportWidth <= 0) return widths;
  const last = columns[columns.length - 1];
  const nonLastTotal = columns.slice(0, -1).reduce((sum, column) => sum + widths[column.id], 0);
  // Keep the other columns at their configured widths. A compact host may
  // shrink only the last column, then scroll when even its minimum will not fit.
  const minimum = mode === 'fit-last'
    ? last.minWidth ?? Math.min(96, widths[last.id])
    : widths[last.id];
  widths[last.id] = Math.max(minimum, viewportWidth - selectionWidth - nonLastTotal);
  return widths;
}
