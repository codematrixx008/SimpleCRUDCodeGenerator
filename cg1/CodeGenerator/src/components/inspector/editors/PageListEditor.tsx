import { useState } from 'react';
import GridSettingsEditor from './GridSettingsEditor';
import { defaultGridColumn, newGridSettings } from '../../../model/designerGridSettings';
import type { DesignerGridSettings } from '../../../models/designer/DesignerDocument';
import { getPageList } from '../../../model';
import type { ChildNode, PageListSettings, TableSchemaItem, TabNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import OrderList from '../OrderList';
import { Panel, Row } from '../shared';

interface PageListEditorProps {
  child: ChildNode;
  tab: TabNode;
  api: EditorApi;
}

export default function PageListEditor({ child, tab, api }: PageListEditorProps) {
  const [advanced, setAdvanced] = useState(false);
  const settings = child.pageList;
  const tables = api.doc.schemas.tables;
  const { schema, columns } = getPageList(child, tab, tables);

  const save = (next: PageListSettings) => api.update(child.id, { pageList: next });
  const saveGrid = (config: DesignerGridSettings) => api.update(child.id, {
    gridSettings: config, pageList: { ...settings, tableId: config.tableId, gridId: config.gridId,
      newGrid: config.gridId == null, order: config.columns.map((row) => String(row.ColumnID)),
      hidden: config.columns.filter((row) => row.IsHidden).map((row) => String(row.ColumnID)) },
  });

  const applySchema = (next?: TableSchemaItem) => {
    const table = next ?? tables.tables.find((item) => item.id === tab.tableId) ?? schema;
    if (table) saveGrid(newGridSettings(table));
    else save({ manual: settings?.manual, tableId: next?.id, newGrid: !!settings?.gridId || settings?.newGrid });
  };

  const move = (id: string, position: number) => {
    const order = columns.map((column) => column.key);
    const current = order.indexOf(id);
    if (current < 0 || position < 0 || position >= order.length || current === position) return;
    order.splice(current, 1);
    order.splice(position, 0, id);
    if (child.gridSettings) {
      if (child.gridSettings.referenceOnly) return;
      saveGrid({ ...child.gridSettings, columns: child.gridSettings.columns.map((row) => ({
        ...row, ColumnOrder: order.indexOf(String(row.ColumnID)),
      })).sort((a, b) => a.ColumnOrder - b.ColumnOrder) });
    } else save({ ...settings, order });
  };

  return (
    <>
      <Panel title="Settings">
        <button type="button" className="btn sm" onClick={() => setAdvanced(!advanced)}>{advanced ? 'Simple settings' : 'Grid metadata'}</button>
        <Row label="Module Name"><b>{tab.name}</b></Row>
        <Row label="Grid ID"><span>{settings?.gridId && !settings.newGrid ? settings.gridId : 'New grid'}</span></Row>
        <Row label="Column schema"><span>{schema?.name ?? 'No matching schema'}</span></Row>
        {settings?.tableId !== undefined && (
          <button className="btn sm" onClick={() => applySchema()}>Use module schema</button>
        )}
        {tables.tables.length > 0 && (
          <select
            aria-label="Use an existing table schema"
            className="select page-list-schema-select"
            value=""
            onChange={(e) => applySchema(tables.tables.find((table) => table.key === e.target.value))}
          >
            <option value="" disabled>Use an existing table schema…</option>
            {tables.tables.map((table) => <option key={table.key} value={table.key}>{table.name}</option>)}
          </select>
        )}
      </Panel>
      {(advanced || child.gridSettings?.referenceOnly) && schema ? <GridSettingsEditor key={child.id} tables={tables}
        value={child.gridSettings ?? { ...newGridSettings(schema), columns: columns.map((column, index) => ({
          ...defaultGridColumn(column, index, !column.visible),
        })) }} onChange={saveGrid} /> : <OrderList
        title="Schema columns"
        items={columns.map((column, index) => ({
          id: column.key,
          name: column.label || column.name,
          index,
          checked: column.visible,
        }))}
        onToggle={(id, checked) => {
          if (child.gridSettings) {
            if (!child.gridSettings.referenceOnly) saveGrid({ ...child.gridSettings, columns: child.gridSettings.columns.map((row) =>
              String(row.ColumnID) === id ? { ...row, IsHidden: !checked } : row) });
            return;
          }
          const hidden = new Set(settings?.hidden);
          if (checked) hidden.delete(id);
          else hidden.add(id);
          save({ ...settings, hidden: [...hidden] });
        }}
        api={{
          moveIndex: (id, offset) => move(id, columns.findIndex((column) => column.key === id) + offset),
          setIndex: move,
        }}
        emptyText="Select a database table to choose columns."
        addLabel=""
      />}
    </>
  );
}
