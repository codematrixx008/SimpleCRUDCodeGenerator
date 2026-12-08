import type { ControlNode, NodeKind, NodePatch } from '../../types/model';
import type { SelectionOptions } from '../../types/ui';
import { GRID_COLS } from '../../model';
import { placeStyle, startLayoutDrag } from './layout';
import ResizeLayer from './ResizeLayer';
import { LockGlyph } from './shared';

interface ControlBoxProps {
  control: ControlNode;
  selected: boolean;
  pickedInList: boolean;
  showResize?: boolean;
  selectedIds: string[];
  columnCount?: number;
  sectionLocked: boolean;
  onSelect: (kind: NodeKind, id: string, options?: SelectionOptions) => void;
  onContextMenu: (kind: NodeKind, id: string, x: number, y: number) => void;
  onResize: (id: string, patch: NodePatch) => void;
  onResetSize: (id: string) => void;
}

/** One control rectangle inside a section's own column grid. */
export default function ControlBox({
  control,
  selected,
  pickedInList,
  showResize = true,
  selectedIds,
  columnCount = GRID_COLS,
  sectionLocked,
  onSelect,
  onContextMenu,
  onResize,
  onResetSize,
}: ControlBoxProps) {
  const dragIds = selectedIds.includes(control.id)
    ? [control.id, ...selectedIds.filter((id) => id !== control.id)]
    : [control.id];
  return (
    <div
      data-node-id={control.id}
      className={
        'control-node' + (selected ? ' selected' : '') +
        (pickedInList ? ' picked-in-list' : '') + (control.locked ? ' locked' : '')
      }
      style={placeStyle(control, columnCount)}
      draggable={!control.locked && !sectionLocked}
      onDragStart={(event) => startLayoutDrag(event, control, columnCount, dragIds)}
      title={`${control.label || control.name} · r${control.row} c${control.col}`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('Control', control.id, {
          additive: e.ctrlKey || e.metaKey,
          range: e.shiftKey,
        });
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!selectedIds.includes(control.id)) onSelect('Control', control.id);
        onContextMenu('Control', control.id, e.clientX, e.clientY);
      }}
    >
      <span className="control-label">{control.label || control.name}</span>
      <LockGlyph node={control} />
      {showResize && selected && !control.locked && !sectionLocked && (
        <ResizeLayer
          node={control}
          columnCount={columnCount}
          previewIds={selectedIds.includes(control.id) ? selectedIds : undefined}
          onResize={onResize}
          onResetSize={onResetSize}
        />
      )}
    </div>
  );
}
