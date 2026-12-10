import { useState } from 'react';
import type { AppTable } from '../models/AppTable';
import type { AppColumn } from '../models/AppColumn';
import type { MetadataCatalog as Catalog } from '../services/metadataService';
import { appTablesApi } from '../api/appTablesApi';
import { appColumnsApi } from '../api/appColumnsApi';
import { Icon } from '../components/ui/icons';
import { BackButton, Field, PageHeader, SaveActions, SaveStatus, Section } from '../layout/MetadataControls';
import { controlTypes, dataTypes, emptyColumn } from './columnOptions';
import { isIncludedInForm } from '../model/databaseMetadata';
import { getColumnChanges } from '../model/metadataChanges';
import { useEditableDocument } from './useEditableDocument';
import { ValidationEditor } from './ValidationEditor';
import { DetailTabs } from './DetailTabs';
import { upgradeColumnDraft } from '../model/validationRules';
import { columnTabs, type ColumnTab } from '../model/columnProperties';
import { ControlProperties, DataSource, Formatting } from './ColumnPropertyTabs';
import { SqlColumnProperties } from './SqlColumnProperties';

export type Navigate = (route: string) => void;
export type Refresh = (update: (current: Catalog) => Catalog) => void;
const columnsRoute = (id: number) => `/app-columns?tableId=${id}`;
const detailRoute = (id: number) => `/app-columns/${id}`;
const tableRoute = (id: number) => `/app-tables/${id}`;
const emptyTable: AppTable = { tableId: 0, tableName: '', tableLabel: '', primaryKeyColumnId: 0, softDeleteColumnName: null, isStandardGridSource: false };
const nullable = (value: string) => value === '' ? null : value;
const optionalNumber = (value: string) => value === '' ? null : Number(value);
const emptyActions = <SaveActions dirty={false} pending={false} busy={false} saveDraft={() => { }} finalSave={() => { }} />;

function SelectOption({ value, options, onChange, label, disabled }: {
  value: string | null; options: Record<string, string>; onChange: (value: string | null) => void; label: string; disabled?: boolean;
}) {
  return (
    <select aria-label={label} value={value ?? ''} disabled={disabled} onChange={(e) => onChange(nullable(e.target.value))}>
      <option value="">None</option>
      {value && !Object.prototype.hasOwnProperty.call(options, value) && <option value={value}>Existing value</option>}
      {Object.entries(options).map(([key, name]) => <option key={key} value={key}>{name}</option>)}
    </select>
  );
}

function Flag({ value, onChange, label, disabled }: {
  value: boolean | null; onChange: (value: boolean) => void; label: string; disabled?: boolean;
}) {
  return <input type="checkbox" aria-label={label} checked={value === true} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />;
}

export function TablesList({ catalog, navigate }: { catalog: Catalog; navigate: Navigate }) {
  const [search, setSearch] = useState('');
  const rows = catalog.tables.filter((table) => `${table.tableId} ${table.tableName} ${table.tableLabel}`.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <PageHeader title="AppTables" actions={emptyActions} />
      <div className="ws-tools">
        <input aria-label="Search tables" placeholder="Search tables" value={search} onChange={(e) => setSearch(e.target.value)} />
        <button className="btn primary" onClick={() => navigate('/app-tables/new')}><Icon name="plus" /> Add Table</button>
      </div>
      <div className="ws-grid-wrap"><table className="ws-grid">
        <thead><tr><th>Table ID</th><th>Table Name</th><th>Table Label</th><th>Primary Key</th><th>Soft Delete Column</th><th>Actions</th></tr></thead>
        <tbody>{rows.map((table) => <tr key={table.tableId}>
          <td>{table.tableId}</td>
          <td><button className="ws-link" onClick={() => navigate(tableRoute(table.tableId))}>{table.tableName}</button></td>
          <td>{table.tableLabel}</td>
          <td>{catalog.columns.find((column) => column.columnId === table.primaryKeyColumnId)?.columnName ?? table.primaryKeyColumnId}</td>
          <td>{table.softDeleteColumnName ?? '—'}</td>
          <td><div className="ws-row-actions">
            <button className="icon-mini" aria-label={`Edit ${table.tableName}`} onClick={() => navigate(tableRoute(table.tableId))}><Icon name="pencil" /></button>
            <button className="icon-mini" aria-label={`${table.tableName} columns`} onClick={() => navigate(columnsRoute(table.tableId))}><Icon name="columns" /></button>
          </div></td>
        </tr>)}</tbody>
      </table>{rows.length === 0 && <p className="ws-empty">No tables found.</p>}</div>
    </>
  );
}

export function TableDetail({ table, catalog, navigate, refresh }: {
  table?: AppTable; catalog: Catalog; navigate: Navigate; refresh: Refresh;
}) {
  const isNew = !table;
  const initial = { table: table ?? emptyTable, primaryColumn: emptyColumn(table?.tableId ?? 0) };
  const document = useEditableDocument(`table:${table?.tableId ?? 'new'}`, initial, async (original, value) => {
    const saved = isNew ? await appTablesApi.create({ table: value.table, primaryColumn: { ...value.primaryColumn, tableId: value.table.tableId, columnId: value.table.primaryKeyColumnId } })
      : await appTablesApi.update({ original: original.table, value: value.table });
    refresh((current) => ({
      ...current,
      tables: [...current.tables.filter((item) => item.tableId !== saved.tableId), saved].sort((a, b) => a.tableId - b.tableId),
      columns: isNew ? [...current.columns, { ...value.primaryColumn, tableId: saved.tableId, columnId: saved.primaryKeyColumnId }] : current.columns,
    }));
    // Registration remains on the same screen until the user navigates. The new record is now committed.
    return { ...value, table: saved };
  });
  const value = document.value.table;
  const patch = (change: Partial<AppTable>) => document.setValue((old) => ({ ...old, table: { ...old.table, ...change } }));
  const pk = document.value.primaryColumn;
  const patchPk = (change: Partial<AppColumn>) => document.setValue((old) => ({ ...old, primaryColumn: { ...old.primaryColumn, ...change } }));
  const registered = isNew && document.original.table.tableId > 0;
  const identityLocked = !isNew || registered;
  return (
    <>
      <PageHeader title={isNew && !registered ? 'New Table' : value.tableName} subtitle="AppTables" actions={<SaveActions {...document} pending={document.pending && !registered} />}>
        <BackButton onClick={() => navigate('/app-tables')}>Table List</BackButton>
        {identityLocked && <button className="btn" onClick={() => navigate(columnsRoute(value.tableId))}>Columns <Icon name="arrowRight" /></button>}
      </PageHeader>
      <SaveStatus {...document} />
      <fieldset className="ws-edit" disabled={document.busy || registered}>
        <div className="ws-sections">
          <Section title="General">
            <Field label="Table ID"><input type="number" min={1} value={value.tableId || ''} readOnly={identityLocked} onChange={(e) => patch({ tableId: Number(e.target.value) })} /></Field>
            <Field label="Table Name"><input value={value.tableName} readOnly={identityLocked} maxLength={128} onChange={(e) => patch({ tableName: e.target.value })} /></Field>
            <Field label="Table Label"><input value={value.tableLabel} maxLength={100} onChange={(e) => patch({ tableLabel: e.target.value })} /></Field>
            <Field label="Primary Key Column ID"><input type="number" min={1} value={value.primaryKeyColumnId || ''} readOnly={identityLocked} onChange={(e) => patch({ primaryKeyColumnId: Number(e.target.value) })} /></Field>
            <Field label="Standard Grid Source"><Flag label="Standard Grid Source" value={value.isStandardGridSource ?? false} onChange={(isStandardGridSource) => patch({ isStandardGridSource })} /></Field>
            <Field label="Soft Delete Column"><input value={value.softDeleteColumnName ?? ''} maxLength={128} onChange={(e) => patch({ softDeleteColumnName: nullable(e.target.value) })} /></Field>
            {identityLocked && <Field label="Primary Key Column"><input readOnly value={catalog.columns.find((column) => column.columnId === value.primaryKeyColumnId)?.columnName ?? pk.columnName} /></Field>}
          </Section>
          {!identityLocked && <Section title="Primary Key">
            <Field label="Column Name"><input value={pk.columnName} maxLength={128} onChange={(e) => patchPk({ columnName: e.target.value })} /></Field>
            <Field label="Data Type"><select value={pk.dataType} onChange={(e) => patchPk({ dataType: e.target.value })}>{dataTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
          </Section>}
        </div>
      </fieldset>
    </>
  );
}

export function ColumnsPage({ table, columnId, isNew, catalog, navigate, refresh }: {
  table: AppTable; columnId?: number; isNew: boolean; catalog: Catalog; navigate: Navigate; refresh: Refresh;
}) {
  const initial = catalog.columns.filter((column) => column.tableId === table.tableId).sort((a, b) => a.columnId - b.columnId);
  const [showAll, setShowAll] = useState(true);
  const [selectedColumnId, setSelectedColumnId] = useState(columnId ?? 0);
  const [activeTab, setActiveTab] = useState<ColumnTab>('General');
  const [search, setSearch] = useState('');
  // List and Detail use the same table-scoped draft. A new column is staged with ID 0 until assigned.
  const [registeredId, setRegisteredId] = useState<number | null>(null);
  const draft = useEditableDocument(`columns:${table.tableId}`, initial, async (original, value) => {
    const changes = getColumnChanges(original, value);
    if (!changes.length) return value;
    const committed = await appColumnsApi.saveByTableId(table.tableId, changes);
    if (isNew) setRegisteredId(changes.find((item) => item.original === null)?.value.columnId ?? registeredId);
    const rows = value.map((item) => committed.find((saved) => saved.columnId === item.columnId) ?? item);
    refresh((current) => ({ ...current, columns: [...current.columns.filter((item) => !committed.some((saved) => saved.columnId === item.columnId)), ...committed] }));
    return rows;
  }, (snapshot) => upgradeColumnDraft(snapshot, initial));
  const newColumn = emptyColumn(table.tableId);
  // A new column is created in the same draft immediately; no separate unsaved state.
  const staged = draft.value.find((column) => !draft.original.some((before) => before.columnId === column.columnId));
  const target = isNew ? (registeredId !== null ? draft.value.find((item) => item.columnId === registeredId) : staged ?? newColumn) : draft.value.find((column) => column.columnId === columnId);
  const update = (id: number, patch: Partial<AppColumn>) => draft.setValue((old) => old.map((item) => item.columnId === id ? { ...item, ...patch } : item));
  const updateTarget = (patch: Partial<AppColumn>) => {
    if (!target) return;
    if (isNew && !staged && !draft.original.some((item) => item.columnId === target.columnId)) {
      const next = { ...newColumn, ...patch };
      draft.setValue((old) => [...old, next]);
    } else update(target.columnId, patch);
  };
  const visible = draft.value.filter((column) => (showAll || isIncludedInForm(column)) && `${column.columnName} ${column.columnHeader ?? ''} ${column.columnId}`.toLowerCase().includes(search.toLowerCase()));
  const detail = isNew || columnId !== undefined;
  const tabs = target ? columnTabs(target) : ['General' as const];
  const currentTab = tabs.includes(activeTab) ? activeTab : 'General';
  const propertyProps = target ? { column: target, columns: draft.value, catalog, onChange: updateTarget } : null;
  const registered = !!target && draft.original.some((column) => column.columnId === target.columnId);
  const identityLocked = !isNew || registered;
  const previousNext = (direction: number) => {
    const index = initial.findIndex((column) => column.columnId === columnId);
    const item = initial[index + direction];
    if (item) navigate(detailRoute(item.columnId));
  };
  return (
    <>
      <PageHeader title={detail ? target?.columnName || 'New Column' : 'AppColumns'} subtitle={detail ? `AppColumns / ${table.tableName}` : undefined} actions={<SaveActions {...draft} />}>
        {detail && <>
          <BackButton onClick={() => navigate(columnsRoute(table.tableId))}>Column List</BackButton>
          {!isNew && <><button className="icon-mini" aria-label="Previous column" disabled={initial.findIndex((c) => c.columnId === columnId) <= 0} onClick={() => previousNext(-1)}><Icon name="arrowLeft" /></button>
            <button className="icon-mini" aria-label="Next column" disabled={initial.findIndex((c) => c.columnId === columnId) >= initial.length - 1} onClick={() => previousNext(1)}><Icon name="arrowRight" /></button></>}
        </>}
      </PageHeader>
      <SaveStatus {...draft} />
      <fieldset className="ws-edit" disabled={draft.busy}>
        {detail && target && <>
          {!isNew && <div className="ws-tools ws-column-selector">
            <label className="ws-inline">Column <select aria-label="Select column" value={selectedColumnId} onChange={(e) => setSelectedColumnId(Number(e.target.value))}>
              {initial.map((column) => <option key={column.columnId} value={column.columnId}>{column.columnName}</option>)}
            </select></label>
            <button className="btn ws-search-button" aria-label="Open selected column" title="Open selected column" disabled={selectedColumnId === columnId || !selectedColumnId} onClick={() => navigate(detailRoute(selectedColumnId))}><Icon name="search" /></button>
          </div>}
          <DetailTabs<ColumnTab> tabs={tabs} active={currentTab} onChange={setActiveTab} />
        </>}
        {!detail ? <>
          <div className="ws-tools">
            <label className="ws-inline">Table <select value={table.tableId} onChange={(e) => navigate(columnsRoute(Number(e.target.value)))}>{catalog.tables.map((item) => <option key={item.tableId} value={item.tableId}>{item.tableName}</option>)}</select></label>
            <input aria-label="Search columns" placeholder="Search columns" value={search} onChange={(e) => setSearch(e.target.value)} />
            <label className="ws-inline"><Flag label="Show all columns" value={showAll} onChange={setShowAll} /> Show all columns</label>
            <button className="btn primary" onClick={() => navigate(`/app-columns/new?tableId=${table.tableId}`)}><Icon name="plus" /> Add Column</button>
          </div>
          <div className="ws-grid-wrap"><table className="ws-grid ws-columns-grid">
            <thead><tr><th>Column ID</th><th>Column</th><th>Label</th><th>Control</th><th>Required</th><th>Read Only</th><th>Hidden</th><th>Form</th><th>Actions</th></tr></thead>
            <tbody>{visible.map((column) => <tr key={column.columnId}>
              <td>{column.columnId || '—'}</td><td>{column.columnName || 'New Column'}</td>
              <td><input aria-label={`${column.columnName} label`} value={column.columnHeader ?? ''} maxLength={150} onChange={(e) => update(column.columnId, { columnHeader: nullable(e.target.value) })} /></td>
              <td><SelectOption label={`${column.columnName} control`} value={column.controlType} options={column.choiceGroupId ? { DRP: 'Dropdown', CMB: 'Combobox' } : controlTypes} onChange={(v) => update(column.columnId, { controlType: v })} /></td>
              {(['isRequired', 'isReadOnly', 'isHidden', 'includedInForm'] as const).map((key) => <td className="ws-check-cell" key={key}><Flag value={key === 'includedInForm' ? isIncludedInForm(column) : column[key]} label={`${column.columnName} ${key}`} onChange={(v) => update(column.columnId, { [key]: v })} /></td>)}
              <td><button className="icon-mini" aria-label={`Edit ${column.columnName}`} onClick={() => navigate(draft.original.some((c) => c.columnId === column.columnId) ? detailRoute(column.columnId) : `/app-columns/new?tableId=${table.tableId}`)}><Icon name="pencil" /></button></td>
            </tr>)}</tbody>
          </table>{!visible.length && <p className="ws-empty">No columns found.</p>}</div>
        </> : target ? currentTab === 'Control Properties' && propertyProps ? <div role="tabpanel" id="column-panel-control-properties" aria-labelledby="column-tab-control-properties"><ControlProperties {...propertyProps} /></div> : currentTab === 'Data Source' && propertyProps ? <div role="tabpanel" id="column-panel-data-source" aria-labelledby="column-tab-data-source"><DataSource {...propertyProps} /></div> : currentTab === 'Formatting' && propertyProps ? <div role="tabpanel" id="column-panel-formatting" aria-labelledby="column-tab-formatting"><Formatting {...propertyProps} /></div> : currentTab === 'Validation' ? <ValidationEditor column={target} columns={draft.value} catalog={catalog} onChange={updateTarget} /> : <div className="ws-sections" role="tabpanel" id="column-panel-general" aria-labelledby="column-tab-general">
          <div className="ws-section-stack">
            <Section title="Basic">
              <Field label="Column Name"><input value={target.columnName} readOnly={identityLocked} maxLength={128} onChange={(e) => updateTarget({ columnName: e.target.value })} /></Field>
              <Field label="Property Name"><input value={target.fieldName ?? ''} maxLength={128} onChange={(e) => updateTarget({ fieldName: nullable(e.target.value) })} /></Field>
              <Field label="Table ID"><input readOnly value={table.tableId} /></Field>
              <Field label="Column ID"><input type="number" min={1} value={target.columnId || ''} readOnly={identityLocked} onChange={(e) => {
                const id = Number(e.target.value);
                if (draft.value.some((item) => item !== target && item.columnId === id)) return;
                updateTarget({ columnId: id });
              }} /></Field>
            </Section>
            <Section title="UI Control">
              <Field label="Label"><input value={target.columnHeader ?? ''} maxLength={150} onChange={(e) => updateTarget({ columnHeader: nullable(e.target.value) })} /></Field>
              <Field label="Control Type"><SelectOption label="Control Type" value={target.controlType} options={target.choiceGroupId ? { DRP: 'Dropdown', CMB: 'Combobox' } : controlTypes} onChange={(v) => updateTarget({ controlType: v })} /></Field>
            </Section>
          </div>
          <div className="ws-section-stack">
            <Section title="Data Type">
              <Field label="Data Type"><select value={target.dataType} onChange={(e) => updateTarget({ dataType: e.target.value })}>{!dataTypes.includes(target.dataType) && <option value={target.dataType}>{target.dataType}</option>}{dataTypes.map((type) => <option key={type}>{type}</option>)}</select></Field>
              <Field label="Length"><input type="number" min={0} value={target.length ?? ''} onChange={(e) => updateTarget({ length: optionalNumber(e.target.value) })} /></Field>
              <Field label="Precision"><input type="number" min={0} value={target.precision ?? ''} onChange={(e) => updateTarget({ precision: optionalNumber(e.target.value) })} /></Field>
            </Section>
            <SqlColumnProperties column={target} onChange={updateTarget} />
            <Section title="Form Settings">
              {([['isRequired', 'Required'], ['isReadOnly', 'Read Only'], ['isHidden', 'Hidden'], ['includedInForm', 'Include in Form']] as const).map(([key, label]) => <label className="ws-inline" key={key}><Flag value={key === 'includedInForm' ? isIncludedInForm(target) : target[key]} label={label} onChange={(v) => updateTarget({ [key]: v })} /> {label}</label>)}
            </Section>
          </div>
        </div> : <p role="alert">Column not found.</p>}
      </fieldset>
    </>
  );
}
