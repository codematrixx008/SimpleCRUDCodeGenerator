import { useEffect, useRef, useState } from 'react';
import { designerApi, type CrudModuleSummary } from '../../../api/designerApi';
import { getApiFailure } from '../../../util/httpClient';
import type { TableSchemaItem } from '../../../types/model';
import { Panel, Row } from '../shared';

// Registry creation is a separate reviewed metadata write, never an implicit side effect of a Page draft.
// Backend revalidates all policy fields against current registered metadata under its transaction lock.
export default function CrudModuleCreatePanel({ table, hasDefault, onCreated, onCancel }: {
  table: TableSchemaItem; hasDefault: boolean;
  onCreated: (module: CrudModuleSummary) => void; onCancel: () => void;
}) {
  const [key, setKey] = useState('');
  const [symbol, setSymbol] = useState('');
  const [create, setCreate] = useState<number[]>([]);
  const [update, setUpdate] = useState<number[]>([]);
  const [required, setRequired] = useState<number[]>([]);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const columns = table.columns.filter(({id, metadata: c}) => c && id !== table.metadata?.primaryKeyColumnId &&
    c.sqlIsIdentity === false && c.sqlIsComputed === false && c.sqlIsRowVersion === false && c.sqlIsNullable != null &&
    !c.isReadOnly && !c.isDisabled && !!c.sqlDataType);
  const toggle = (set: (ids: number[]) => void, ids: number[], id: number, checked: boolean) => {
    set(checked ? [...ids, id] : ids.filter(x => x !== id)); setReviewed(false);
  };
  const submit = async () => {
    if (busy || !reviewed) return;
    setBusy(true); setError('');
    try {
      const module = await designerApi.createCrudModule({ TableID: table.id, ModuleKey: key.trim(), GeneratedSymbol: symbol.trim(), IsDefault: !hasDefault,
        Policy: { Version: 1, CreateColumnIds: create, UpdateColumnIds: update, RequiredInsertColumnIds: required } });
      if (mounted.current) onCreated(module);
    } catch (e) { if (mounted.current) setError(getApiFailure(e).message); }
    finally { if (mounted.current) setBusy(false); }
  };
  return <Panel title={hasDefault ? 'Register separate CRUD variant' : 'Register first CRUD module'}>
    <p className="muted small">{hasDefault ? 'Exceptional independent contract. The existing default will not change.' : 'This becomes the default compatible CRUD contract for new Pages.'} Review the registered table fields, not this Page’s layout. Creation commits metadata separately; it does not publish code.</p>
    <Row label="Module key"><input className="text-input" value={key} disabled={busy} maxLength={128} placeholder="department" onChange={e => {setKey(e.target.value); setReviewed(false);}} /></Row>
    <Row label="Generated symbol"><input className="text-input" value={symbol} disabled={busy} maxLength={128} placeholder="Department" onChange={e => {setSymbol(e.target.value); setReviewed(false);}} /></Row>
    <table><thead><tr><th>Registered field</th><th>Create</th><th>Update</th><th>Required insert</th></tr></thead><tbody>
      {columns.map(c => <tr key={c.id}><td>{c.name}</td>
        <td><input type="checkbox" aria-label={`${c.name} create`} disabled={busy} checked={create.includes(c.id)} onChange={e => {toggle(setCreate,create,c.id,e.target.checked); if (!e.target.checked) setRequired(required.filter(x=>x!==c.id));}} /></td>
        <td><input type="checkbox" aria-label={`${c.name} update`} disabled={busy} checked={update.includes(c.id)} onChange={e => toggle(setUpdate,update,c.id,e.target.checked)} /></td>
        <td><input type="checkbox" aria-label={`${c.name} required insert`} disabled={busy || !create.includes(c.id)} checked={required.includes(c.id)} onChange={e => toggle(setRequired,required,c.id,e.target.checked)} /></td>
      </tr>)}
    </tbody></table>
    {columns.length === 0 && <p className="muted small">No explicitly eligible writable fields in loaded metadata. Review registered SQL properties before continuing.</p>}
    <label><input type="checkbox" checked={reviewed} disabled={busy} onChange={e => setReviewed(e.target.checked)} /> I reviewed the complete shared write policy and understand this is a separate metadata save.</label>
    {error && <p role="alert" className="error-box small-error">{error}</p>}
    <div className="p-buttons"><button className="btn" disabled={busy} onClick={onCancel}>Cancel</button>
      <button className="btn" disabled={busy || !reviewed || !/^[a-z][A-Za-z0-9]*$/.test(key.trim()) || !/^[A-Z][A-Za-z0-9]*$/.test(symbol.trim())} onClick={submit}>{busy ? 'Saving…' : 'Create reviewed module'}</button></div>
  </Panel>;
}
