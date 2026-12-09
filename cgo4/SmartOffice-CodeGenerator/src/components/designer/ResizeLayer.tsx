import { useRef } from 'react';
import type { PointerEvent } from 'react';
import { GRID_COLS, allowedColumnSpans, gridPlacement, snapColumnSpan } from '../../model';
import type { GridPlacement } from '../../model';
import type { LayoutNode, NodePatch } from '../../types/model';
import { gridTracks } from './layout';

const RESIZE_HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const;
type ResizeHandle = (typeof RESIZE_HANDLES)[number];

const clampValue = (v: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, Math.round(v)));

interface PreviewNode {
  el: HTMLElement;
  width: number;
  height: number;
}

interface ResizeDrag {
  id: string;
  pointerId: number;
  handle: ResizeHandle;
  startClientX: number;
  startClientY: number;
  scale: number;
  colStep: number;
  rowStep: number;
  minWidth: number;
  minHeight: number;
  placement: GridPlacement;
  last: GridPlacement;
  preview: PreviewNode[];
  moved: boolean;
}

interface ResizeLayerProps {
  node: LayoutNode;
  columnCount?: number;
  /** Other selected nodes that should follow the same resize (multi-select). */
  previewIds?: string[];
  onResize: (id: string, patch: NodePatch) => void;
  onResetSize: (id: string) => void;
}

/* draw.io-style selection handles: drag an edge/corner to resize.
   The element follows the pointer pixel-by-pixel while dragging and snaps to
   the grid on release, so resizing feels as smooth as the sidebar resizer. */
export default function ResizeLayer({
  node,
  columnCount = GRID_COLS,
  previewIds,
  onResize,
  onResetSize,
}: ResizeLayerProps) {
  const drag = useRef<ResizeDrag | null>(null);

  const begin = (handle: ResizeHandle) => (e: PointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0 || drag.current) return;
    const nodeEl = e.currentTarget.closest<HTMLElement>('.section-node, .control-node');
    const grid = nodeEl?.parentElement;
    if (!nodeEl || !grid) return;
    e.preventDefault();
    e.stopPropagation();

    const { colStep, rowStep } = gridTracks(grid, columnCount);
    const scale = grid.currentCSSZoom ?? 1;
    const style = getComputedStyle(grid);
    const colGap = parseFloat(style.columnGap) || 0;
    const rowGap = parseFloat(style.rowGap) || 0;
    const ids = previewIds && previewIds.length ? previewIds : [node.id];
    const preview: PreviewNode[] = [];
    for (const id of ids) {
      const el = id === node.id
        ? nodeEl
        : grid.querySelector<HTMLElement>(`[data-node-id="${CSS.escape(id)}"]`);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      preview.push({ el, width: rect.width / scale, height: rect.height / scale });
    }
    if (!preview.length) return;

    const placement = gridPlacement(node, columnCount);
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = {
      id: node.id,
      pointerId: e.pointerId,
      handle,
      startClientX: e.clientX,
      startClientY: e.clientY,
      scale,
      colStep,
      rowStep,
      minWidth: Math.max(16, colStep - colGap),
      minHeight: Math.max(16, rowStep - rowGap),
      placement,
      last: placement,
      preview,
      moved: false,
    };
  };

  const move = (e: PointerEvent<HTMLSpanElement>) => {
    const session = drag.current;
    if (!session || session.pointerId !== e.pointerId) return;
    const { handle, placement, last } = session;
    const dx = (e.clientX - session.startClientX) / session.scale;
    const dy = (e.clientY - session.startClientY) / session.scale;
    const dCols = dx / session.colStep;
    const dRows = dy / session.rowStep;

    let { row, col, rowSpan, colSpan } = placement;
    if (handle.includes('e') && Math.round(dCols) !== 0) {
      const available = columnCount - col;
      if (!allowedColumnSpans(columnCount) || available >= 2)
        colSpan = snapColumnSpan(colSpan + dCols, columnCount, available);
    }
    if (handle.includes('w') && Math.round(dCols) !== 0) {
      const end = col + colSpan;
      if (!allowedColumnSpans(columnCount) || end >= 2) {
        colSpan = snapColumnSpan(colSpan - dCols, columnCount, end);
        col = end - colSpan;
      }
    }
    if (handle.includes('s')) rowSpan += Math.max(1 - rowSpan, Math.round(dRows));
    if (handle.includes('n')) {
      const delta = clampValue(dRows, -row, rowSpan - 1);
      row += delta;
      rowSpan -= delta;
    }
    const next = { row, col, rowSpan, colSpan };

    if (!session.moved && dx === 0 && dy === 0) return;
    session.moved = true;
    if (last.row !== next.row || last.col !== next.col ||
      last.rowSpan !== next.rowSpan || last.colSpan !== next.colSpan) {
      session.last = next;
    }

    // Smooth, pixel-precise preview that ignores the grid until release.
    const widthDelta = handle.includes('e') ? dx : handle.includes('w') ? -dx : 0;
    const heightDelta = handle.includes('s') ? dy : handle.includes('n') ? -dy : 0;
    const shiftX = handle.includes('w') ? dx : 0;
    const shiftY = handle.includes('n') ? dy : 0;
    for (const p of session.preview) {
      p.el.style.width = `${Math.max(session.minWidth, p.width + widthDelta)}px`;
      p.el.style.height = `${Math.max(session.minHeight, p.height + heightDelta)}px`;
      p.el.style.transform = shiftX || shiftY ? `translate(${shiftX}px, ${shiftY}px)` : '';
    }
  };

  const end = (e: PointerEvent<HTMLSpanElement>, commit: boolean) => {
    const session = drag.current;
    if (!session || session.pointerId !== e.pointerId) return;
    drag.current = null;
    for (const p of session.preview) {
      p.el.style.width = '';
      p.el.style.height = '';
      p.el.style.transform = '';
    }
    if (!commit || !session.moved) return;
    const { placement, last } = session;
    if (last.row === placement.row && last.col === placement.col &&
      last.rowSpan === placement.rowSpan && last.colSpan === placement.colSpan) return;
    onResize(session.id, last);
  };

  return (
    <div className="resize-layer">
      {RESIZE_HANDLES.map((h) => (
        <span
          key={h}
          className={'rz rz-' + h}
          onPointerDown={begin(h)}
          onPointerMove={move}
          onPointerUp={(e) => end(e, true)}
          onPointerCancel={(e) => end(e, false)}
          onLostPointerCapture={(e) => end(e, false)}
          onClick={(e) => e.stopPropagation()}
        />
      ))}
      <button
        className="rz-reset"
        title={`Reset size (${node.colSpan}×${node.rowSpan})`}
        onPointerDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          onResetSize(node.id);
        }}
      >
        ⟲
      </button>
      <span className="rz-size">
        {Math.max(1, node.colSpan || 1)}×{Math.max(1, node.rowSpan || 1)}
      </span>
    </div>
  );
}
