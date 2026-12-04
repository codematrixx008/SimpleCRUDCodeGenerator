import type { LayoutNode } from '../types/model';
import { GRID_COLS, clampInt } from './helpers';

export type GridPlacement = Pick<LayoutNode, 'row' | 'col' | 'rowSpan' | 'colSpan'>;

/** Clamp a placement to the given grid (canvas grid or a section's inner grid). */
export function gridPlacement(node: GridPlacement, cols = GRID_COLS): GridPlacement {
  const width = Math.max(1, cols);
  const colSpan = clampInt(node.colSpan, 1, width);
  return {
    row: clampInt(node.row, 0, Number.MAX_SAFE_INTEGER),
    col: clampInt(node.col, 0, width - colSpan),
    rowSpan: clampInt(node.rowSpan, 1, Number.MAX_SAFE_INTEGER),
    colSpan,
  };
}

export function gridOverlap(a: GridPlacement, b: GridPlacement): boolean {
  return a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan &&
    a.col < b.col + b.colSpan && b.col < a.col + a.colSpan;
}

export function findGridSpace(
  placement: GridPlacement,
  occupied: GridPlacement[],
  cols = GRID_COLS
): GridPlacement {
  const width = Math.max(1, cols);
  const lastCol = width - clampInt(placement.colSpan, 1, width);
  const candidateRows = new Set([placement.row, placement.row + 1]);
  for (const box of occupied) {
    const nextRow = box.row + box.rowSpan;
    if (nextRow > placement.row) candidateRows.add(nextRow);
  }
  for (const row of [...candidateRows].sort((a, b) => a - b)) {
    const firstCol = row === placement.row ? placement.col : 0;
    for (let col = firstCol; col <= lastCol; col += 1) {
      const candidate = { ...placement, row, col };
      if (!occupied.some((box) => gridOverlap(box, candidate))) return candidate;
    }
  }
  return placement;
}
