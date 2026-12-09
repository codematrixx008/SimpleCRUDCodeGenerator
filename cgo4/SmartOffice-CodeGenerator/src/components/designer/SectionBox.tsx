import { useRef } from 'react';
import type { NodeKind, NodePatch, SectionNode } from '../../types/model';
import type { DragPayload, DropTarget, SelectionOptions } from '../../types/ui';
import { GRID_COLS, sectionColumns, sortByIndex } from '../../model';
import { sectionMenuButtons } from '../../model/menuActions';
import SectionTypeIcon from '../ui/SectionTypeIcon';
import MenuButtons from './MenuButtons';
import ControlBox from './ControlBox';
import { gridCellAt, placeStyle, positionLabel, startLayoutDrag } from './layout';
import ResizeLayer from './ResizeLayer';
import { LockGlyph } from './shared';
import { useDropZone } from './useDropZone';

interface SectionBoxProps {
  section: SectionNode;
  canvasColumns?: number;
  selectionId: string | null;
  selectedIds: string[];
  controlListSelection: string[];
  onSelect: (kind: NodeKind, id: string, options?: SelectionOptions) => void;
  onDropPayload: (payload: DragPayload, target: DropTarget) => void;
  onContextMenu: (kind: NodeKind, id: string, x: number, y: number) => void;
  onResize: (id: string, patch: NodePatch) => void;
  onResetSize: (id: string) => void;
}

/** Section rectangle: header, nested control grid, resize handles and drop zone. */
export default function SectionBox({
  section,
  canvasColumns = GRID_COLS,
  selectionId,
  selectedIds,
  controlListSelection,
  onSelect,
  onDropPayload,
  onContextMenu,
  onResize,
  onResetSize,
}: SectionBoxProps) {
  const controlGridRef = useRef<HTMLDivElement>(null);
  const cols = sectionColumns(section);
  const drop = useDropZone((payload, event) => {
    const grid = controlGridRef.current;
    onDropPayload(payload, {
      kind: 'section',
      sectionId: section.id,
      ...(payload.source === 'canvas' && grid
        ? gridCellAt(grid, event, payload.kind === 'control' ? cols : canvasColumns)
        : {}),
    });
  }, 'control');
  const controls = sortByIndex(section.controls || []);
  const sectionType = section.sectionType || 'List';
  const selectedSet = new Set(selectedIds);
  if (selectionId) selectedSet.add(selectionId);

  return (
    <div
      data-node-id={section.id}
      className={
        'section-node dropzone section-' +
        sectionType.toLowerCase() +
        (selectionId === section.id ? ' selected' : '') +
        (section.locked ? ' locked' : '') +
        (section.autoHeight ? ' auto-height' : '') +
        (drop.over ? ' drop-over' : '')
      }
      style={placeStyle(section, canvasColumns)}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('Section', section.id);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu('Section', section.id, e.clientX, e.clientY);
      }}
      {...drop.handlers}
    >
      <div
        className="node-head section-head"
        draggable={!section.locked}
        onDragStart={(event) => startLayoutDrag(event, section, canvasColumns)}
      >
        <SectionTypeIcon type={sectionType} />
        <span className="node-name">{section.name}</span>
        <span className="node-meta">{positionLabel(section, canvasColumns)}</span>
        <LockGlyph node={section} />
        {section.menuButtons?.some((button) => button.visible) && <MenuButtons buttons={sectionMenuButtons(section)} />}
      </div>
      <div
        ref={controlGridRef}
        className="control-grid"
        style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
      >
        {sectionType === 'List' && section.gridSettings && <div className="section-grid-preview" style={{gridColumn: '1 / -1'}}>
          <div className="section-grid-preview-head">{section.gridSettings.columns.filter(c => !c.IsHidden).sort((a,b) => a.ColumnOrder-b.ColumnOrder).map(c => <span key={c.ColumnID}>{c.ColumnHeader}</span>)}</div>
          <div className="muted small">Grid preview · column metadata only</div>
        </div>}
        {controls.map((control) => (
          <ControlBox
            key={control.id}
            control={control}
            selected={selectedSet.has(control.id)}
            pickedInList={controlListSelection.includes(control.id)}
            showResize={selectedSet.size <= 1 || selectionId === control.id}
            selectedIds={selectedIds}
            columnCount={cols}
            sectionLocked={section.locked}
            onSelect={onSelect}
            onContextMenu={onContextMenu}
            onResize={onResize}
            onResetSize={onResetSize}
          />
        ))}
        {!controls.length && !section.gridSettings && (
          <div className="grid-empty small">Drop controls here · or add a table column</div>
        )}
      </div>
      {selectionId === section.id && !section.locked && (
        <ResizeLayer
          node={section}
          columnCount={canvasColumns}
          onResize={onResize}
          onResetSize={onResetSize}
        />
      )}
    </div>
  );
}
