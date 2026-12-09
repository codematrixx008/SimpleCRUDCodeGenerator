import type { ReactNode } from 'react';
import type { ControlNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { ColumnSpanInput, NumInput, Panel, Row } from '../shared';

interface MultiControlEditorProps {
  controls: ControlNode[];
  maxColumns: number;
  api: EditorApi;
  footer: ReactNode;
}

/** Inspector shown when several controls are selected at once. */
export default function MultiControlEditor({
  controls,
  maxColumns,
  api,
  footer,
}: MultiControlEditorProps) {
  const ids = controls.map((control) => control.id);
  const first = controls[0];
  const allLocked = controls.every((control) => control.locked);

  return (
    <>
      <Panel title={`${controls.length} controls selected`}>
        <p className="muted small">
          Edits below apply to every selected control. Drag the resize handles on the highlighted
          control to resize the whole group together.
        </p>
        <div className="selection-list">
          {controls.map((control) => (
            <span key={control.id} className="selection-chip">
              {control.label || control.name}
            </span>
          ))}
        </div>
      </Panel>

      <Panel title="Grid size — all selected">
        <Row label="Column span">
          <ColumnSpanInput
            value={first.colSpan}
            max={Math.max(1, maxColumns)}
            onChange={(value) => api.updateMany(ids, { colSpan: value }, 'multi-col-span')}
          />
        </Row>
        <Row label="Row span">
          <NumInput
            value={first.rowSpan}
            min={1}
            max={999}
            onChange={(value) => api.updateMany(ids, { rowSpan: value }, 'multi-row-span')}
          />
        </Row>
      </Panel>

      <Panel title="Group actions">
        <div className="btn-group">
          <button
            className="btn sm"
            onClick={() => api.toggleLockMany(ids, !allLocked)}
          >
            {allLocked ? 'Unlock all' : 'Lock all'}
          </button>
        </div>
        <div className="p-buttons">
          <button className="btn danger" onClick={() => api.removeMany(ids)}>
            Delete {controls.length} controls
          </button>
        </div>
      </Panel>

      {footer}
    </>
  );
}
