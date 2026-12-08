import type { CSSProperties, DragEvent } from 'react';
import { startDrag } from '../../lib/dnd';
import { GRID_COLS, gridPlacement } from '../../model';
import type { LayoutNode } from '../../types/model';

/** Human-readable range, e.g. R0-1, C0-4 (zero-based grid coordinates). */
export function positionLabel(node: LayoutNode, cols = GRID_COLS): string {
  const { row, col, rowSpan, colSpan } = gridPlacement(node, cols);
  return `R${row}-${row + rowSpan}, C${col}-${col + colSpan}`;
}

/** Convert grid row/col/span values into CSS grid placement. */
export function placeStyle(node: LayoutNode, cols = GRID_COLS): CSSProperties {
  const { row, col, rowSpan, colSpan } = gridPlacement(node, cols);
  return {
    gridColumn: `${col + 1} / span ${colSpan}`,
    gridRow: `${row + 1} / span ${rowSpan}`,
  };
}

export function gridTracks(grid: HTMLElement, cols = GRID_COLS) {
  const style = getComputedStyle(grid);
  const paddingLeft = parseFloat(style.paddingLeft) || 0;
  const paddingTop = parseFloat(style.paddingTop) || 0;
  const width = grid.clientWidth - paddingLeft - (parseFloat(style.paddingRight) || 0);
  return {
    paddingLeft,
    paddingTop,
    colStep: Math.max(1, (width + (parseFloat(style.columnGap) || 0)) / Math.max(1, cols)),
    rowStep: Math.max(1, (parseFloat(style.gridAutoRows) || 0) + (parseFloat(style.rowGap) || 0)),
  };
}

export function gridCellAt(grid: HTMLElement, { clientX, clientY }: DragEvent, cols = GRID_COLS) {
  const rect = grid.getBoundingClientRect();
  const scale = grid.currentCSSZoom ?? 1;
  const { paddingLeft, paddingTop, rowStep, colStep } = gridTracks(grid, cols);
  return {
    col: Math.floor(((clientX - rect.left) / scale - grid.clientLeft + grid.scrollLeft - paddingLeft) / colStep),
    row: Math.floor(((clientY - rect.top) / scale - grid.clientTop + grid.scrollTop - paddingTop) / rowStep),
  };
}

export function startLayoutDrag(
  e: DragEvent<HTMLElement>,
  node: LayoutNode,
  cols = GRID_COLS,
  ids?: string[]
) {
  const grid = e.currentTarget.closest('.section-node, .control-node')?.parentElement;
  e.stopPropagation();
  if (node.locked || !grid) {
    e.preventDefault();
    return;
  }
  const cell = gridCellAt(grid, e, cols);
  const { row, col } = gridPlacement(node, cols);
  startDrag(e, {
    source: 'canvas',
    kind: node.type === 'Section' ? 'section' : 'control',
    id: node.id,
    ...(node.type === 'Control' ? { ids: ids && ids.length ? ids : [node.id] } : {}),
    rowOffset: Math.max(0, cell.row - row),
    colOffset: Math.max(0, cell.col - col),
  });
}
