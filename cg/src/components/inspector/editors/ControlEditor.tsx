import { useState } from 'react';
import type { ReactNode } from 'react';
import type { ControlNode, Doc, LocateEntry, SectionNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import InspectorTabs from '../InspectorTabs';
import OrderList from '../OrderList';
import { ColumnList } from '../schemaLists';
import { GridFields, IndexControl, Panel, Row } from '../shared';
import { controlLabel } from '../../../workspace/columnOptions';
import { isIncludedInForm } from '../../../model/databaseMetadata';

interface ControlEditorProps {
  entry: LocateEntry;
  doc: Doc;
  api: EditorApi;
  footer: ReactNode;
}

export default function ControlEditor({ entry, doc, api, footer }: ControlEditorProps) {
  const control = entry.node as ControlNode;
  const section = entry.section as SectionNode;
  const table = doc.schemas?.tables?.tables?.find((t) => control.tableId !== undefined ? t.id === control.tableId : t.name === control.table);
  const metadata = table?.columns.find((column) => column.id === control.columnId)?.metadata;
  const tableColumns = table?.columns || [];
  const [tabName, setTabName] = useState('Settings');

  return (
    <InspectorTabs tabs={['Settings', 'Columns']} active={tabName} onChange={setTabName} footer={footer}>
      {tabName === 'Settings' && (
        <>
          <Panel title="Control">
            <Row label="Label">
              <input
                className="text-input"
                value={control.label || ''}
                onChange={(e) => api.update(control.id, { label: e.target.value }, 'label')}
              />
            </Row>
            <Row label="Table">
              <input
                className="text-input"
                value={control.table || ''}
                readOnly={control.columnId !== undefined}
                onChange={(e) => api.update(control.id, { table: e.target.value }, 'table')}
              />
            </Row>
            <Row label="Field">
              <select
                className="select"
                value={control.field || ''}
                onChange={(e) => {
                  const column = tableColumns.find((item) => item.name === e.target.value);
                  if (column) {
                    api.update(control.id, {
                      field: column.name,
                      schemaId: column.id,
                      columnId: column.id,
                      tableId: table?.id,
                      dataType: column.type,
                    }, 'field');
                  }
                }}
              >
                {control.field && !tableColumns.some((c) => c.name === control.field) && (
                  <option value={control.field}>{control.field}</option>
                )}
                {tableColumns.map((c) => (
                  <option key={c.key} value={c.name}>
                    {c.label || c.name}
                  </option>
                ))}
              </select>
            </Row>
            <Row label="Type">
              <input
                className="text-input"
                value={control.dataType || 'text'}
                readOnly={!!metadata}
                onChange={(e) => api.update(control.id, { dataType: e.target.value }, 'type')}
              />
            </Row>
            {metadata && (
              <>
                <Row label="Control Type"><span className="readonly-value">{controlLabel(metadata.controlType)}</span></Row>
                <Row label="Required"><span className="readonly-value">{metadata.isRequired ? 'Yes' : 'No'}</span></Row>
                <Row label="Read Only"><span className="readonly-value">{metadata.isReadOnly ? 'Yes' : 'No'}</span></Row>
                <Row label="Hidden"><span className="readonly-value">{metadata.isHidden ? 'Yes' : 'No'}</span></Row>
                <Row label="Include in Form"><span className="readonly-value">{isIncludedInForm(metadata) ? 'Yes' : 'No'}</span></Row>
                {metadata.length !== null && <Row label="Length"><span className="readonly-value">{metadata.length}</span></Row>}
              </>
            )}
            <IndexControl node={control} api={api} />
          </Panel>

          <Panel title="Grid placement">
            <GridFields node={control} api={api} maxSpan={section.columns || 8} />
          </Panel>

          <Panel title="Quick actions">
            <div className="btn-group">
              <button className="btn sm primary" onClick={api.finalSave}>
                Final Save
              </button>
            </div>
          </Panel>

          <div className="p-buttons">
            <button className="btn danger" onClick={() => api.remove(control.id)}>
              Delete control
            </button>
          </div>
        </>
      )}
      {tabName === 'Columns' && (
        <>
          <OrderList
            title="Controls in this section"
            items={section.controls.map((c) => ({
              id: c.id,
              name: c.label || c.name,
              index: c.index,
            }))}
            activeId={entry.node.id}
            onPickedChange={api.setControlListSelection}
            onSelect={(id) => {
              api.select('Control', id);
              setTabName('Settings');
            }}
            onToggle={(id, checked) => {
              if (checked || !api.remove(id) || id !== control.id) return;
              const remaining = section.controls.find((sibling) => sibling.id !== id);
              if (remaining) api.select('Control', remaining.id);
              else api.select('Section', section.id);
            }}
            api={api}
            emptyText="No controls yet. Drag a table column into this section."
            addLabel="Add first table column"
            onAdd={() => api.addControl(section.id)}
            headerActions
          />
          <Panel title="Table schema → controls">
            <ColumnList key={section.id} doc={doc} section={section} api={api} />
          </Panel>
        </>
      )}
    </InspectorTabs>
  );
}
