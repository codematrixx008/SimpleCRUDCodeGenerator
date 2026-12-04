import { useEffect, useState } from 'react';
import { designerApi } from '../../../api/designerApi';
import { defaultGridColumn, newGridSettings, settingsFromCatalog } from '../../../model/designerGridSettings';
import type { DesignerGrid, DesignerGridColumn, DesignerGridSettings } from '../../../models/designer/DesignerDocument';
import type { TableSchema } from '../../../types/model';
import { getApiFailure } from '../../../util/httpClient';
import GridColumnJsonEditor from './GridColumnJsonEditor';
import GridSourcesEditor from './GridSourcesEditor';
import { Panel, Row, Check } from '../shared';

/** Inspector visibility only. Keep the full grid metadata and its editors intact.
 * Re-enable these controls in a later advanced-editor design without changing SQL. */
const SHOW_ADVANCED_GRID_PROPERTIES = false;

interface GridSettingsEditorProps {
  value: DesignerGridSettings;
  tables: TableSchema;
  onChange: (value: DesignerGridSettings) => void;
}

/** Shared PageList / SectionList metadata editor. Catalog references are immutable. */
export default function GridSettingsEditor({ value, tables, onChange }: GridSettingsEditorProps) {
  const [catalog, setCatalog] = useState<DesignerGrid[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const orderedColumns = [...value.columns].sort((a, b) => a.ColumnOrder - b.ColumnOrder);
  const selected = orderedColumns.find((column) => column.ColumnID === selectedId);
  const selectedIndex = orderedColumns.findIndex((column) => column.ColumnID === selectedId);
  const readOnly = value.referenceOnly === true;
  const table = tables.tables.find((item) => item.id === value.tableId);
  const sourceTableIds = new Set([value.tableId, ...value.sources.map((source) => source.TableID)]);
  const available = tables.tables.filter((item) => sourceTableIds.has(item.id)).flatMap((item) => item.columns).filter((column) => !value.columns.some((row) => row.ColumnID === column.id));

  useEffect(() => {
    let active = true;
    designerApi.grids().then((rows) => { if (active) { setCatalog(rows); setLoaded(true); } })
      .catch((failure: unknown) => { if (active) setError(getApiFailure(failure).message); });
    return () => { active = false; };
  }, []);

  async function selectGrid(id: number) {
    if (!id || busy) return;
    setBusy(true);
    setError('');
    try {
      const entry = await designerApi.grid(id);
      if (!tables.tables.some((item) => item.id === entry.Grid.TableID)) throw new Error('Grid source is outside the active metadata.');
      onChange(settingsFromCatalog(entry));
      setSelectedId(null);
    } catch (failure) {
      setError(getApiFailure(failure).message);
    } finally {
      setBusy(false);
    }
  }

  function changeColumn(patch: Partial<DesignerGridColumn>) {
    if (!selected || readOnly) return;
    onChange({ ...value, columns: value.columns.map((row) => row.ColumnID === selected.ColumnID ? { ...row, ...patch } : row) });
  }

  function reorder(offset: number) {
    if (readOnly) return;
    const columns = [...value.columns].sort((a, b) => a.ColumnOrder - b.ColumnOrder);
    const index = columns.findIndex((row) => row.ColumnID === selectedId);
    const target = index + offset;
    if (index < 0 || target < 0 || target >= columns.length) return;
    [columns[index], columns[target]] = [columns[target], columns[index]];
    onChange({ ...value, columns: columns.map((row, order) => ({ ...row, ColumnOrder: order })) });
  }

  function removeColumn() {
    if (!selected || readOnly || selected.ColumnID === (value.rowIdColumnId ?? table?.metadata?.primaryKeyColumnId)) return;
    onChange({ ...value, columns: value.columns.filter((row) => row.ColumnID !== selected.ColumnID)
      .sort((a, b) => a.ColumnOrder - b.ColumnOrder).map((row, order) => ({ ...row, ColumnOrder: order })) });
    setSelectedId(null);
  }

  return (
    <>
      <Panel title="Grid configuration">
        <Row label="Registered grid">
          <select className="select" aria-label="Registered grid" value={value.gridId ?? ''} disabled={busy}
            onChange={(event) => void selectGrid(Number(event.target.value))}>
            <option value="">New grid</option>
            {value.gridId != null && !catalog.some((grid) => grid.GridID === value.gridId) && <option value={value.gridId}>{value.gridId}</option>}
            {catalog.filter((grid) => tables.tables.some((item) => item.id === grid.TableID)).map((grid) => (
              <option key={grid.GridID} value={grid.GridID}>{grid.GridID} — {tables.tables.find((item) => item.id === grid.TableID)?.name}</option>
            ))}
          </select>
        </Row>
        <Row label="Source table">
          <select className="select" aria-label="Grid source table" value={value.tableId}
            disabled={value.gridId != null || busy} onChange={(event) => {
              const next = tables.tables.find((item) => item.id === Number(event.target.value));
              if (next) { onChange(newGridSettings(next)); setSelectedId(null); }
            }}>
            {tables.tables.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Row>
        {value.gridId != null && <button className="btn sm" type="button" onClick={() => {
          if (!table || !window.confirm('Create a new independent grid from this table? Existing grid metadata will not be modified.')) return;
          onChange(newGridSettings(table)); setSelectedId(null);
        }}>Create independent grid</button>}
        {readOnly && <div className="muted small">Registered grid reference (read only).</div>}
        {!loaded && !error && <div className="muted small">Loading registered grids…</div>}
        {error && <div role="alert" className="small">{error}</div>}
      </Panel>
      <Panel title="Grid columns">
        <Row label="Column">
          <select className="select" aria-label="Grid column" value={selected?.ColumnID ?? ''}
            onChange={(event) => setSelectedId(event.target.value ? Number(event.target.value) : null)}>
            <option value="">Select column ({orderedColumns.length})</option>
            {orderedColumns.map((row, index) => (
              <option key={row.ColumnID} value={row.ColumnID}>
                {index + 1}. {row.ColumnHeader}{row.IsHidden ? ' (hidden)' : ''}
              </option>
            ))}
          </select>
        </Row>
        {!readOnly && <select className="select" aria-label="Add grid column" value="" onChange={(event) => {
          const column = available.find((item) => item.id === Number(event.target.value));
          if (column) {
            onChange({ ...value, columns: [...value.columns, defaultGridColumn(column,
              Math.max(-1, ...value.columns.map((row) => row.ColumnOrder)) + 1, false)] });
            setSelectedId(column.id);
          }
        }}>
          <option value="">Add column…</option>
          {available.map((column) => <option key={column.id} value={column.id}>{column.label}</option>)}
        </select>}
        {selected && !readOnly && <fieldset style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}>
          <div className="btn-group">
            <button type="button" className="btn sm" disabled={selectedIndex <= 0} onClick={() => reorder(-1)}>Up</button>
            <button type="button" className="btn sm" disabled={selectedIndex >= orderedColumns.length - 1} onClick={() => reorder(1)}>Down</button>
            <button type="button" className="btn sm danger" disabled={selected.ColumnID === (value.rowIdColumnId ?? table?.metadata?.primaryKeyColumnId)}
              onClick={removeColumn}>Remove</button>
          </div>
          <Check label="Hidden" checked={selected.IsHidden} onChange={(IsHidden) => changeColumn({ IsHidden })} />
          {/* Advanced, grid-specific overrides are deliberately hidden, not reset or removed. */}
          {SHOW_ADVANCED_GRID_PROPERTIES && <>
            <Row label="Header"><input className="text-input" aria-label="Grid column header" value={selected.ColumnHeader} maxLength={150}
              onChange={(event) => changeColumn({ ColumnHeader: event.target.value })} /></Row>
            <Check label="Link" checked={selected.IsLink} onChange={(IsLink) => changeColumn({ IsLink })} />
            <Check label="Searchable" checked={selected.Searchable} onChange={(Searchable) => changeColumn({ Searchable })} />
            <Row label="Width"><input className="text-input" type="number" min={1} value={selected.ColumnWidth ?? ''}
              onChange={(event) => changeColumn({ ColumnWidth: event.target.value === '' ? null : Number(event.target.value) })} /></Row>
            <Row label="Minimum width"><input className="text-input" type="number" min={1} value={selected.MinWidth ?? ''}
              onChange={(event) => changeColumn({ MinWidth: event.target.value === '' ? null : Number(event.target.value) })} /></Row>
            {(['Align', 'HeaderAlignment'] as const).map((field) => <Row key={field} label={field === 'Align' ? 'Cell alignment' : 'Header alignment'}>
              <select className="select" value={selected[field] ?? ''} onChange={(event) => changeColumn({ [field]: event.target.value || null })}>
                {['', 'left', 'center', 'right'].map((item) => <option key={item} value={item}>{item || 'Default'}</option>)}
              </select>
            </Row>)}
            <Row label="Display type"><input className="text-input" value={selected.DisplayType} maxLength={32}
              onChange={(event) => changeColumn({ DisplayType: event.target.value })} /></Row>
            <Row label="Renderer"><input className="text-input" value={selected.RendererKey ?? ''} maxLength={60}
              onChange={(event) => changeColumn({ RendererKey: event.target.value || null })} /></Row>
            <Row label="Value type"><input className="text-input" value={selected.ValueKind ?? ''} maxLength={24}
              onChange={(event) => changeColumn({ ValueKind: event.target.value || null })} /></Row>
            <Row label="Pinned"><select className="select" value={selected.Pinned ?? ''} onChange={(event) => changeColumn({ Pinned: event.target.value || null })}>
              {['', 'left', 'right'].map((item) => <option key={item} value={item}>{item || 'None'}</option>)}
            </select></Row>
            <GridColumnJsonEditor column={selected} onChange={changeColumn} />
          </>}
        </fieldset>}
      </Panel>
      {/* Registered source relationships are still persisted and resolved; hide their advanced editor for now. */}
      {SHOW_ADVANCED_GRID_PROPERTIES && <GridSourcesEditor value={value} tables={tables} onChange={onChange} />}
    </>
  );
}
