import { useBsMessages } from '../../localization/BsMessagesProvider';
import { useEffect, useRef, useState, type ComponentType } from 'react';
import type { BsModuleSearchDefinition, BsSearchCriteria, BsSearchFormProps, BsSearchResult } from './BsModuleSearch';
import './BsSearchDialog.css';
export function BsSearchDialog({ definition, appliedCriteria, onRun, onClose }: {
  definition: BsModuleSearchDefinition;
  appliedCriteria?: BsSearchCriteria;
  onRun: (criteria: BsSearchCriteria, signal: AbortSignal) => Promise<BsSearchResult>;
  onClose: () => void;
}) {
  const uiText = useBsMessages();
  const [criteria, setCriteria] = useState<BsSearchCriteria>({ ...definition.initialCriteria, ...appliedCriteria });
  const [Form, setForm] = useState<ComponentType<BsSearchFormProps> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const epoch = useRef(0);
  useEffect(() => {
    let active = true;
    setForm(null);
    definition.loadForm().then(module => { if (active) setForm(() => module.default); }).catch(e => { if (active) setError(String(e)); });
    return () => { active = false; epoch.current++; abort.current?.abort(); };
  }, [definition]);
  useEffect(() => { if (Form) panel.current?.querySelector<HTMLInputElement>('input,select,textarea,button')?.focus(); }, [Form]);
  const close = () => { epoch.current++; abort.current?.abort(); onClose(); };
  const run = async () => {
    if (busy) return;
    const id = ++epoch.current;
    abort.current?.abort(); const controller = new AbortController(); abort.current = controller;
    setBusy(true); setError('');
    try { await onRun({ ...criteria }, controller.signal); }
    catch (e) { if (id === epoch.current && !controller.signal.aborted) setError(e instanceof Error ? e.message : String(e)); }
    finally { if (id === epoch.current) setBusy(false); }
  };
  return <div className="bs-search-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
    <div ref={panel} className="bs-search-dialog" role="dialog" aria-modal="true" aria-label={definition.title} onKeyDown={e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }}>
      <header className="bs-search-header"><strong>{definition.title}</strong><button type="button" onClick={close} aria-label="Close search">×</button></header>
      <div className="bs-search-content">{Form ? <Form value={criteria} onChange={setCriteria} disabled={busy}/> : <p role="status">Loading search form…</p>}{error && <p role="alert" className="bs-search-error">{error}</p>}</div>
      <footer className="bs-search-actions"><button type="button" disabled={busy} onClick={() => setCriteria({ ...definition.initialCriteria })}>Reset form</button><button type="button" disabled={busy} onClick={close}>{uiText("Cancel", "Cancel")}</button><button type="button" disabled={busy || !Form} onClick={() => { void run(); }}>{busy ? 'Searching…' : 'Search'}</button></footer>
    </div>
  </div>;
}
