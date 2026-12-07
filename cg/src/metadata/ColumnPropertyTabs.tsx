import type { AppColumn } from '../models/AppColumn';
import type { MetadataCatalog } from '../services/metadataService';
import { humanLabel, patchObject, readArray, readObject } from '../model/columnProperties';
import { Icon } from '../components/ui/icons';
import { Field, Section } from '../workspace/WorkspaceControls';
import { valueKinds } from './columnOptions';

type Props = { column: AppColumn; catalog: MetadataCatalog; columns: AppColumn[]; onChange: (patch: Partial<AppColumn>) => void };
type JsonRow = Record<string, unknown>;
const nullable = (value: string) => value === '' ? null : value;
const objectRow = (value: unknown): value is JsonRow => !!value && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value) : '';

function Choice({ value, options, onChange, label, empty = 'Default' }: {
  value?: string | null; options: Record<string, string>; onChange: (value: string | null) => void; label: string; empty?: string;
}) {
  return <select aria-label={label} value={value ?? ''} onChange={e => onChange(nullable(e.target.value))}>
    <option value="">{empty}</option>
    {value && !Object.prototype.hasOwnProperty.call(options, value) && <option value={value}>Existing value</option>}
    {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select>;
}

function TriState({ value, onChange, label }: { value?: boolean | null; onChange: (value: boolean | null) => void; label: string }) {
  return <Choice label={label} value={value == null ? null : String(value)} options={{ true: 'Yes', false: 'No' }} onChange={v => onChange(v == null ? null : v === 'true')} />;
}

function ObjectChoice({ settings, name, label, options, update }: { settings: JsonRow; name: string; label: string; options: Record<string, string>; update: (name: string, value: unknown) => void }) {
  return <Field label={label}><Choice label={label} value={text(settings[name]) || null} options={options} onChange={v => update(name, v ?? undefined)} /></Field>;
}

function ObjectFlag({ settings, name, label, update }: { settings: JsonRow; name: string; label: string; update: (name: string, value: unknown) => void }) {
  return <Field label={label}><TriState label={label} value={typeof settings[name] === 'boolean' ? settings[name] as boolean : null} onChange={v => update(name, v ?? undefined)} /></Field>;
}

export function ControlProperties({ column, onChange }: Props) {
  const type = column.controlType ?? '';
  const settings = readObject(column.controlSettingsJson);
  const update = (name: string, value: unknown) => onChange({ controlSettingsJson: patchObject(column.controlSettingsJson, name, value) });
  const numeric = ['NUM', 'DEC', 'SPN', 'CUR', 'PCT'].includes(type);
  const options = ['DRP', 'CMB', 'LKP', 'MCB', 'RAD'].includes(type);
  return <div className="ws-sections">
    <div className="ws-section-stack">
      <Section title="General Settings">
        <Field label="Placeholder"><input maxLength={200} value={column.placeholder ?? ''} onChange={e => onChange({ placeholder: nullable(e.target.value) })} /></Field>
        <Field label="Help Text"><input maxLength={500} value={column.helpText ?? ''} onChange={e => onChange({ helpText: nullable(e.target.value) })} /></Field>
        <Field label="Disabled"><TriState label="Disabled" value={column.isDisabled} onChange={v => onChange({ isDisabled: v })} /></Field>
        <Field label="Clearable"><TriState label="Clearable" value={column.clearable} onChange={v => onChange({ clearable: v })} /></Field>
      </Section>
      {numeric && <Section title="Numeric Limits">
        {(['min', 'max', 'step'] as const).map((key, i) => <Field key={key} label={['Minimum Value', 'Maximum Value', 'Step'][i]}><input inputMode="decimal" value={column[key] ?? ''} onChange={e => onChange({ [key]: nullable(e.target.value) })} /></Field>)}
      </Section>}
    </div>
    <Section title="Control Settings">
      <ObjectChoice settings={settings} name="Layout" label="Label Layout" options={{ horizontal: 'Horizontal', vertical: 'Vertical' }} update={update} />
      {['TXT', 'TXA', 'RTE'].includes(type) && <Field label="Rows"><input type="number" min={1} max={100} value={text(settings.Rows)} onChange={e => update('Rows', e.target.value === '' ? undefined : Number(e.target.value))} /></Field>}
      {options && <ObjectFlag settings={settings} name="RetainCurrentOption" label="Retain Current Option" update={update} />}
      {options && <ObjectFlag settings={settings} name="ResetOnFilterChange" label="Reset on Filter Change" update={update} />}
      {type === 'LKP' && <ObjectChoice settings={settings} name="LookupInputMode" label="Lookup Input Mode" options={{ combobox: 'Combobox' }} update={update} />}
      {settings.ComponentType !== undefined && <Field label="Component Override"><input readOnly value={humanLabel(text(settings.ComponentType))} /></Field>}
    </Section>
  </div>;
}

function registeredOptions(catalog: MetadataCatalog, key: 'sourceKey' | 'actionKey' | 'valueAdapterKey') {
  return Object.fromEntries([...new Set(catalog.columns.map(c => c[key]).filter((v): v is string => !!v))].sort().map(v => [v, humanLabel(v)]));
}

function RowDelete({ onClick, label }: { onClick: () => void; label: string }) {
  return <button type="button" className="icon-mini" aria-label={label} onClick={onClick}><Icon name="trash" /></button>;
}

function ListHeader({ title, onAdd, disabled }: { title: string; onAdd: () => void; disabled?: boolean }) {
  return <div className="ws-tools ws-property-tools"><h2>{title}</h2><button type="button" className="btn" disabled={disabled} onClick={onAdd}><Icon name="plus" /> Add</button></div>;
}

function StaticOptions({ column, onChange }: Props) {
  const rows = readArray(column.optionsJson);
  const save = (next: unknown[]) => onChange({ optionsJson: next.length ? JSON.stringify(next) : null });
  const update = (index: number, value: unknown) => save(rows.map((r, i) => i === index ? value : r));
  const objectMode = rows.some(objectRow) || column.controlType === 'MCB';
  return <section className="ws-property-list">
    <ListHeader title="Static Dropdown Options" onAdd={() => save([...rows, objectMode ? { Value: '', Label: '' } : ''])} />
    <div className="ws-grid-wrap"><table className="ws-grid ws-property-grid">
      <thead><tr><th>Value</th><th>Label</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((row, i) => {
        const obj = objectRow(row) ? row : null;
        const value = obj ? obj.Value : row;
        const supported = typeof row === 'string' || (obj !== null && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'));
        return <tr key={i}><td>{supported ? <input aria-label={`Option ${i + 1} value`} value={typeof value === 'boolean' ? String(value) : text(value)} readOnly={typeof value === 'boolean'} onChange={e => {
          const next = typeof value === 'number' ? Number(e.target.value) : e.target.value;
          if (typeof next === 'number' && (!e.target.value || !Number.isFinite(next))) return;
          update(i, obj ? { ...obj, Value: next } : next);
        }} /> : <span>Existing option</span>}</td>
          <td>{obj && supported ? <input aria-label={`Option ${i + 1} label`} value={text(obj.Label)} onChange={e => update(i, { ...obj, Label: e.target.value })} /> : <span>{typeof row === 'string' ? row : '—'}</span>}</td>
          <td><RowDelete label={`Delete option ${i + 1}`} onClick={() => save(rows.filter((_, index) => index !== i))} /></td></tr>;
      })}</tbody>
    </table>{!rows.length && <p className="ws-empty">No options.</p>}</div>
  </section>;
}

function OptionColumns({ column, catalog, onChange }: Props) {
  const rows = readArray(column.optionColumnsJson);
  const save = (next: unknown[]) => onChange({ optionColumnsJson: next.length ? JSON.stringify(next) : null });
  const update = (i: number, patch: JsonRow) => save(rows.map((r, j) => i === j && objectRow(r) ? { ...r, ...patch } : r));
  // Provider-specific field names come only from existing metadata and known registered columns.
  const known = new Set<string>();
  for (const c of catalog.columns) {
    if (c.sourceKey !== column.sourceKey || c.choiceGroupId !== column.choiceGroupId || (!column.sourceKey && !column.choiceGroupId && c.columnId !== column.columnId)) continue;
    for (const r of readArray(c.optionColumnsJson)) if (objectRow(r) && typeof r.key === 'string') known.add(r.key);
  }
  for (const r of rows) if (objectRow(r) && typeof r.key === 'string' && r.key) known.add(r.key);
  const options = Object.fromEntries([...known].sort().map(k => [k, humanLabel(k)]));
  return <section className="ws-property-list">
    <ListHeader title="Dropdown Display Columns" disabled={!known.size} onAdd={() => save([...rows, { key: '', header: '' }])} />
    <div className="ws-grid-wrap"><table className="ws-grid ws-property-grid">
      <thead><tr><th>Field</th><th>Header</th><th>Width</th><th>Searchable</th><th>Actions</th></tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{objectRow(row) && typeof row.key === 'string' ? <>
        <td><Choice label={`Option field ${i + 1}`} value={text(row.key)} options={options} empty="Select field" onChange={v => update(i, { key: v ?? '', header: row.header || (v ? humanLabel(v) : '') })} /></td>
        <td><input aria-label={`Option header ${i + 1}`} value={text(row.header)} onChange={e => update(i, { header: e.target.value })} /></td>
        <td><input aria-label={`Option width ${i + 1}`} type="number" min={1} value={text(row.width)} onChange={e => { const { width: _, ...rest } = row; save(rows.map((r, j) => j !== i ? r : e.target.value ? { ...rest, width: Number(e.target.value) } : rest)); }} /></td>
        <td><TriState label={`Option searchable ${i + 1}`} value={typeof row.searchable === 'boolean' ? row.searchable : null} onChange={v => { const { searchable: _, ...rest } = row; save(rows.map((r, j) => j !== i ? r : v === null ? rest : { ...rest, searchable: v })); }} /></td>
      </> : <td colSpan={4}>Existing column settings</td>}<td><RowDelete label={`Delete option column ${i + 1}`} onClick={() => save(rows.filter((_, j) => j !== i))} /></td></tr>)}</tbody>
    </table>{!rows.length && <p className="ws-empty">No option columns.</p>}</div>
  </section>;
}

function Dependencies({ column, columns, catalog, onChange }: Props) {
  const settings = readObject(column.optionDependsOnJson);
  const rows = Object.entries(settings);
  const fields = Object.fromEntries(columns.filter(c => c.columnId !== column.columnId && c.fieldName).map(c => [c.fieldName!, c.columnHeader || c.columnName]));
  const known = new Set<string>(rows.map(([key]) => key));
  for (const c of catalog.columns) if (c.sourceKey && c.sourceKey === column.sourceKey) Object.keys(readObject(c.optionDependsOnJson)).forEach(k => known.add(k));
  const candidates = [...known].filter(k => !Object.prototype.hasOwnProperty.call(settings, k));
  const save = (next: JsonRow) => onChange({ optionDependsOnJson: Object.keys(next).length ? JSON.stringify(next) : null });
  return <section className="ws-property-list">
    <div className="ws-tools ws-property-tools"><h2>Dependencies</h2><button type="button" className="btn" disabled={!candidates.length || !Object.keys(fields).length} onClick={() => save({ ...settings, [candidates[0]]: Object.keys(fields)[0] })}><Icon name="plus" /> Add</button></div>
    <div className="ws-grid-wrap"><table className="ws-grid ws-property-grid"><thead><tr><th>Filter</th><th>Depends on</th><th>Actions</th></tr></thead><tbody>
      {rows.map(([key, value]) => <tr key={key}><td>{humanLabel(key)}</td><td>{typeof value === 'string' ? <Choice label={`${humanLabel(key)} dependency`} value={value} options={fields} onChange={v => { if (v !== null) save({ ...settings, [key]: v }); }} /> : 'Existing dependency'}</td><td><RowDelete label={`Delete ${humanLabel(key)} dependency`} onClick={() => { const next = { ...settings }; delete next[key]; save(next); }} /></td></tr>)}
    </tbody></table>{!rows.length && <p className="ws-empty">No dependencies.</p>}</div>
  </section>;
}

export function DataSource(props: Props) {
  const { column, catalog, onChange } = props;
  const choiceAllowed = ['DRP', 'CMB'].includes(column.controlType ?? '');
  const kind = column.choiceGroupId ? 'choice' : column.sourceKey ? 'source' : 'static';
  return <div className="ws-property-area">
    <div className="ws-sections">
      <Section title="Source Configuration">
        <Field label="Source Type"><input readOnly value={kind === 'choice' ? 'App Choices' : kind === 'source' ? 'Registered Source' : 'Static / None'} /></Field>
        {<Field label="Source"><Choice label="Source" value={column.sourceKey} options={registeredOptions(catalog, 'sourceKey')} onChange={v => onChange({ sourceKey: v, choiceGroupId: null, choiceValueMode: null })} /></Field>}
        {choiceAllowed && <><Field label="Choice Group"><select aria-label="Choice Group" value={column.choiceGroupId ?? ''} onChange={e => {
            const id = e.target.value === '' ? null : Number(e.target.value);
            onChange({ choiceGroupId: id, sourceKey: id === null ? column.sourceKey : null, choiceValueMode: id === null ? null : column.choiceValueMode ?? 'id' });
          }}>
            <option value="">None</option>
            {column.choiceGroupId != null && !catalog.choiceGroups?.some(g => g.id === column.choiceGroupId) && <option value={column.choiceGroupId} disabled>Unavailable group ({column.choiceGroupId})</option>}
            {(catalog.choiceGroups ?? []).map(group => <option key={group.id} value={group.id} disabled={!group.isActive}>{group.groupName} ({group.groupKey})</option>)}
          </select></Field>
          {column.choiceGroupId && <Field label="Choice Value"><select aria-label="Choice Value" value={column.choiceValueMode ?? 'id'} onChange={e => onChange({ choiceValueMode: e.target.value })}><option value="id">ID</option><option value="name">Name</option><option value="code">Code</option></select></Field>}</>}
        <Field label="Action"><Choice label="Action" value={column.actionKey} options={registeredOptions(catalog, 'actionKey')} onChange={v => onChange({ actionKey: v })} /></Field>
      </Section>
      <Section title="Option Settings">
        <Field label="Loading Mode"><Choice label="Loading Mode" value={column.optionLoadingMode} options={{ eager: 'Eager', lazy: 'Lazy' }} onChange={v => onChange({ optionLoadingMode: v })} /></Field>
        <Field label="Search Mode"><Choice label="Search Mode" value={column.optionSearchMode} options={{ local: 'Local', server: 'Server' }} onChange={v => onChange({ optionSearchMode: v })} /></Field>
        <Field label="Searchable"><TriState label="Searchable" value={column.searchable} onChange={v => onChange({ searchable: v })} /></Field>
        <Field label="Creatable"><TriState label="Creatable" value={column.creatable} onChange={v => onChange({ creatable: v })} /></Field>
      </Section>
    </div>
    {kind === 'static' && <StaticOptions {...props} />}
    <OptionColumns {...props} />
    <Dependencies {...props} />
  </div>;
}

export function Formatting({ column, catalog, onChange }: Props) {
  const settings = readObject(column.formatJson);
  const update = (name: string, value: unknown) => onChange({ formatJson: patchObject(column.formatJson, name, value) });
  const numeric = ['NUM', 'DEC', 'SPN', 'CUR', 'PCT'].includes(column.controlType ?? '');
  const temporal = ['DAT', 'TIM', 'DTM'].includes(column.controlType ?? '');
  return <div className="ws-sections">
    <Section title="Value Configuration">
      <Field label="Value Type"><Choice label="Value Type" value={column.valueKind} options={valueKinds} onChange={v => onChange({ valueKind: v })} /></Field>
      <Field label="Value Adapter"><Choice label="Value Adapter" value={column.valueAdapterKey} options={registeredOptions(catalog, 'valueAdapterKey')} onChange={v => onChange({ valueAdapterKey: v })} /></Field>
    </Section>
    <Section title="Display Format">
      <Field label="Locale"><Choice label="Locale" value={text(settings.locale) || null} options={{ 'en-IN': 'English (India)', 'en-US': 'English (US)', 'en-GB': 'English (UK)', 'hi-IN': 'Hindi (India)' }} onChange={v => update('locale', v ?? undefined)} /></Field>
      {numeric && <>
        <Field label="Decimal Places"><input type="number" min={0} max={20} value={text(settings.decimalPlaces)} onChange={e => update('decimalPlaces', e.target.value === '' ? undefined : Number(e.target.value))} /></Field>
        <ObjectFlag settings={settings} name="useGrouping" label="Grouping Separator" update={update} />
        {column.controlType === 'CUR' && <Field label="Currency"><input maxLength={3} value={text(settings.currency)} onChange={e => update('currency', e.target.value ? e.target.value.toUpperCase() : undefined)} /></Field>}
      </>}
      {temporal && <>
        {column.controlType !== 'TIM' && <ObjectChoice settings={settings} name="dateFormat" label="Date Format" options={{ 'dd/MM/yyyy': 'DD/MM/YYYY', 'MM/dd/yyyy': 'MM/DD/YYYY', 'yyyy-MM-dd': 'YYYY-MM-DD' }} update={update} />}
        {column.controlType !== 'DAT' && <ObjectChoice settings={settings} name={column.controlType === 'TIM' ? 'timeFormat' : 'dateTimeFormat'} label={column.controlType === 'TIM' ? 'Time Format' : 'Date Time Format'} options={column.controlType === 'TIM' ? { 'HH:mm': '24-hour', 'hh:mm a': '12-hour' } : { 'dd/MM/yyyy HH:mm': 'DD/MM/YYYY 24-hour', 'dd/MM/yyyy hh:mm a': 'DD/MM/YYYY 12-hour', 'yyyy-MM-dd HH:mm': 'ISO date 24-hour' }} update={update} />}
      </>}
    </Section>
  </div>;
}
