import { useEffect, useMemo, useRef, useState } from 'react';
import { designerApi } from '../../api/designerApi';
import { previewFreshModels, applyFreshPreview, resolveFreshPreview } from '../../api/freshModelPreviewApi';
import { workspaceApi } from '../../api/workspaceApi';
import { actionable, requiresExplicit, selectionReady } from '../../model/freshWorkspaceApproval';
import type { WorkspaceChangeSet, WorkspaceHistory, WorkspaceReceipt, WorkspaceResolution, WorkspaceRollbackPreview } from '../../models/generation/Workspace';
import { getApiFailure } from '../../util/httpClient';
import { useWorkspaceSession } from '../../workspace/WorkspaceSession';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import type { ModelPreviewChange, WorkspaceModelPreview } from '../../models/generation/FreshModelPreview';
import { buildPreviewTree, splitPreviewDiff, type PreviewNode } from '../../model/freshModelPreview';
import type { DiffLine } from '../../model/generationDiff';
import Modal from '../ui/Modal';
import './freshModelPreview.css';

const mark: Record<ModelPreviewChange['status'], string> = { New: '+', Modified: 'M', Unchanged: '✓', Untracked: '!', PreserveDeveloperChange: '✓', Merge: '⇄', Conflict: '!', DeletedExternally: '!', Retire: '−' };
function TreeNode({ node, selected, onSelect }: { node: PreviewNode; selected: string; onSelect: (file: string) => void }) {
  const [open, setOpen] = useState(true);
  if (node.file) return <li><button type="button" className={`fresh-tree-row fresh-tree-file ${selected === node.path ? 'selected' : ''}`} aria-pressed={selected === node.path} title={`${node.path} — ${node.file.status}`} onClick={() => onSelect(node.path)}>
    <span className="fresh-file-icon" aria-hidden="true">{node.name.endsWith('.sql') ? 'SQL' : node.name.endsWith('.cs') ? 'C#' : node.name.endsWith('.json') ? 'JSN' : node.name.endsWith('.mjs') ? 'JS' : 'TS'}</span><span className="fresh-tree-name">{node.name}</span><span className={`fresh-mark ${node.file.status.toLowerCase()}`} aria-label={node.file.status}>{mark[node.file.status]}</span>
  </button></li>;
  return <li><button type="button" className="fresh-tree-row" aria-expanded={open} onClick={() => setOpen(v => !v)} title={node.path}><span aria-hidden="true">{open ? '▾' : '▸'}</span><span className="fresh-folder" aria-hidden="true">▰</span><span className="fresh-tree-name">{node.name}</span></button>
    {open && <ul>{node.children.map(child => <TreeNode key={child.path} node={child} selected={selected} onSelect={onSelect} />)}</ul>}
  </li>;
}
function DiffCell({ line, side }: { line?: DiffLine; side: 'left' | 'right' }) {
  return <div className={`fresh-diff-cell ${line?.kind ?? 'empty'}`}><span className="fresh-line-number" aria-hidden="true">{side === 'left' ? line?.oldLine : line?.newLine}</span><span className="fresh-line-mark" aria-hidden="true">{line?.kind === 'added' ? '+' : line?.kind === 'removed' ? '−' : ''}</span><code>{line?.text || ' '}</code></div>;
}
function SourceCompare({ file }: { file: ModelPreviewChange }) {
  const rows = useMemo(() => splitPreviewDiff(file.originalContent, file.generatedContent), [file]);
  return <div className="fresh-source">
    <div className="fresh-source-labels"><strong>Original — selected project</strong><strong>Generated — preview</strong></div>
    {file.originalContent === null && <p className="fresh-source-notice">New file: no original exists in this project.</p>}
    {rows ? <div className="fresh-diff-scroll" tabIndex={0} aria-label="Side-by-side source difference"><div className="fresh-diff-table">{rows.map((row, i) => <div className="fresh-diff-row" key={i}><DiffCell line={row.left} side="left"/><DiffCell line={row.right} side="right"/></div>)}</div></div> : <><p className="fresh-source-notice">Exact line diff is too large. Showing complete files.</p><div className="fresh-source-fallback"><pre tabIndex={0}>{file.originalContent ?? ''}</pre><pre tabIndex={0}>{file.generatedContent}</pre></div></>}
  </div>;
}
export default function FreshModelPreviewDialog({ initialPageId, initialTemplateId, onClose }: { initialPageId?: number | null; initialTemplateId?: string; onClose: () => void }) {
  const { active } = useWorkspaceSession();
  const [pages, setPages] = useState<DesignerPage[]>([]);
  const [pageId, setPageId] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<WorkspaceModelPreview | null>(null);
  const [selected, setSelected] = useState('');
  const [showUnchanged, setShowUnchanged] = useState(true);
  const [view, setView] = useState<'compare' | 'original' | 'generated'>('compare');
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, WorkspaceResolution['choice']>>({});
  const [mergeText, setMergeText] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<WorkspaceReceipt | null>(null);
  const [history, setHistory] = useState<WorkspaceHistory[]>([]);
  const [rollback, setRollback] = useState<WorkspaceRollbackPreview | null>(null);
  const [rollbackWorkspace, setRollbackWorkspace] = useState('');
  const transaction = useRef('');
  const rollbackTransaction = useRef('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    let current = true;
    designerApi.pages().then(items => {
      if (!current) return;
      const eligible = items.filter(p => p.IsActive && p.PrimaryTableID != null);
      setPages(eligible);
      setPageId(eligible.some(p => p.PageID === initialPageId) ? initialPageId! : eligible[0]?.PageID ?? 0);
    }).catch((e: unknown) => { if (current) setError(getApiFailure(e).message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; request.current?.abort(); };
  }, [initialPageId]);
  const clear = () => { setPreview(null); setSelected(''); setError(''); setApprovedIds([]); setChoices({}); setMergeText(null); transaction.current = ''; };
  const generate = async () => {
    if (!active || busy || !pageId) return;
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    clear(); setBusy(true); setView('compare');
    try {
      const result = await previewFreshModels(active, pageId, controller.signal);
      if (controller.signal.aborted) return;
      if (result.workspaceId !== active.workspaceId || result.workspaceRevision !== active.revision || result.pageId !== pageId || !result.approval) throw new Error('Unexpected preview identity. Generate again.');
      setPreview(result);
      const matches = initialTemplateId ? result.files.filter(f => f.templateId === initialTemplateId) : [];
      if (initialTemplateId && matches.length !== 1) { setError(matches.length ? 'Several matching artifacts exist; select the intended file.' : 'The requested artifact is not available in this generation plan.'); setSelected(''); }
      else setSelected((matches[0] ?? result.files[0])?.relativePath ?? '');
    } catch (e) { if (!controller.signal.aborted) setError(getApiFailure(e).message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const visible = useMemo(() => (preview?.files ?? []).filter(f => showUnchanged || f.status !== 'Unchanged'), [preview, showUnchanged]);
  const tree = useMemo(() => buildPreviewTree(visible), [visible]);
  const file = visible.find(f => f.relativePath === selected) ?? (initialTemplateId ? undefined : visible[0]);
  const count = (status: ModelPreviewChange['status']) => preview?.files.filter(f => f.status === status).length ?? 0;
  const stale = preview && (!active || preview.workspaceId !== active.workspaceId || preview.workspaceRevision !== active.revision);
  const approval = preview?.approval;
  const change = approval?.changes.find(c => c.changeId === file?.changeId);
  const ready = !!preview?.canApply && !stale && !busy && selectionReady(approval, approvedIds, choices);
  const refreshHistory = async () => {
    if (!active) return;
    setError(''); setBusy(true); setRollback(null);
    try { setHistory((await workspaceApi.history(active.workspaceId)).filter(h => h.scope === 'FreshAR02')); setRollbackWorkspace(active.workspaceId); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const apply = async () => {
    if (!ready || !approval || !active) return;
    if (!window.confirm(`Apply ${approvedIds.length} reviewed files to the selected target project? SQL files are copied only, never executed.`)) return;
    setBusy(true); setError('');
    // Keep the same ID on an ambiguous network failure so retry uses replay protection.
    if (!transaction.current) transaction.current = crypto.randomUUID().replace(/-/g, '');
    try {
      const resolutions = approvedIds.map(changeId => ({ changeId, choice: choices[changeId] ?? 'Automatic' }));
      const result = await applyFreshPreview(approval, approvedIds, resolutions, transaction.current);
      setReceipt(result); clear();
    } catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const acceptMerge = async () => {
    if (!approval || !change || mergeText === null || stale || busy) return;
    setBusy(true); setError('');
    try {
      const next: WorkspaceChangeSet = await resolveFreshPreview(approval, { changeId: change.changeId, choice: 'ReviewedMerge', mergedContent: mergeText });
      setPreview(p => p && ({ ...p, approval: next, files: p.files.map(f => f.changeId === change.changeId ? { ...f, status: 'Merge' as const, mergedContent: next.changes.find(c => c.changeId === change.changeId)?.mergedContent } : f) }));
      setChoices(old => ({ ...old, [change.changeId]: 'UseMerged' })); setMergeText(null); transaction.current = '';
    } catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const previewRollback = async (id: string) => {
    if (!active || active.workspaceId !== rollbackWorkspace) return;
    setBusy(true); setError(''); setRollback(null); rollbackTransaction.current = '';
    try { setRollback(await workspaceApi.rollbackPreview(active.workspaceId, id)); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const restore = async () => {
    if (!active || active.workspaceId !== rollbackWorkspace || !rollback || rollback.conflicts.length || busy) return;
    if (!window.confirm('Restore the complete reviewed operation, including ownership state? Database metadata is not rolled back.')) return;
    setBusy(true); setError('');
    if (!rollbackTransaction.current) rollbackTransaction.current = crypto.randomUUID().replace(/-/g, '');
    try { setReceipt(await workspaceApi.rollback(active.workspaceId, rollback, rollbackTransaction.current)); setRollback(null); clear(); setHistory([]); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const recover = async () => {
    if (!active || busy || !window.confirm('Recover interrupted transactions in the selected workspace? Conflicting developer changes will not be overwritten.')) return;
    setBusy(true); setError('');
    try { await workspaceApi.recover(active.workspaceId); clear(); setRollback(null); setHistory([]); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const selectFile = (path: string) => { setSelected(path); setMergeText(null); };
  const selectId = (id: string, checked: boolean) => { setApprovedIds(old => checked ? [...new Set([...old, id])] : old.filter(x => x !== id)); transaction.current = ''; };
  const shownFile = file && change && choices[change.changeId] === 'UseMerged' && file.mergedContent != null ? { ...file, generatedContent: file.mergedContent } : file;
  return <Modal wide labelId="fresh-preview-title" onClose={() => { if (!busy) onClose(); }}>
    <div className="modal-head"><div><h3 id="fresh-preview-title">Generate Project — Standard CRUD Preview</h3><p>Base Project (AR03) · 23 templates, shared registration and metadata SQL preview · guarded test lifecycle</p></div><button type="button" className="btn" disabled={busy} onClick={onClose} aria-label="Close">×</button></div>
    <div className="fresh-preview">
      <div className="fresh-target"><span>Target project</span><strong>{active?.name ?? 'No active project'}</strong><code>{active?.rootPath ?? 'Configure a project first.'}</code></div>
      <div className="fresh-toolbar"><label htmlFor="fresh-page">Saved page</label><select id="fresh-page" data-initial-focus value={pageId} disabled={loading || busy} onChange={e => { clear(); setPageId(Number(e.target.value)); }}><option value={0}>Select saved page</option>{pages.map(p => <option key={p.PageID} value={p.PageID}>{p.PageTitle || p.PageName} ({p.PageID})</option>)}</select><button type="button" className="btn primary" disabled={loading || busy || !pageId || active?.mode !== 'Existing'} onClick={() => void generate()}>{busy ? 'Generating…' : 'Generate / Refresh'}</button><span role="status">{loading ? 'Loading saved pages…' : busy ? 'Reading committed metadata and comparing…' : preview ? 'Preview generated' : 'Final Save before generating.'}</span></div>
      {error && <p role="alert" className="ws-error fresh-error">{error}</p>}
      {stale && <p role="alert">Workspace changed. Generate a new preview.</p>}
      {preview && !stale ? <>
        <div className="fresh-summary"><span className="fresh-mark new">+ {count('New')} New</span><span className="fresh-mark modified">M {count('Modified')} Modified</span><span className="fresh-mark unchanged">✓ {count('Unchanged')} Unchanged</span><span className="fresh-mark removed">− {count('Retire')} Removed</span><span>! {count('Untracked') + count('Conflict') + count('DeletedExternally')} review</span><span>⇄ {count('Merge')} merge</span><span>✓ {count('PreserveDeveloperChange')} preserved</span><label><input type="checkbox" checked={showUnchanged} onChange={e => setShowUnchanged(e.target.checked)}/> Show unchanged</label></div>
        <div className="fresh-split"><aside className="fresh-tree"><h4>Changes ({visible.length})</h4>{tree.length ? <ul>{tree.map(node => <TreeNode key={node.path} node={node} selected={file?.relativePath ?? ''} onSelect={selectFile}/>)}</ul> : <p>No visible changes.</p>}</aside>
          <section className="fresh-inspector" aria-label="File preview">{file ? <><div className="fresh-file-head"><strong>{file.relativePath}</strong><span>{file.templateId} · {file.status}</span></div>{change && actionable(change.status) && <div className="fresh-approval"><label><input type="checkbox" disabled={busy} checked={approvedIds.includes(change.changeId)} onChange={e => selectId(change.changeId, e.target.checked)}/> Include in Apply</label><span>Ownership: {file.ownership}</span>{requiresExplicit(change.status) && <label>Resolution <select disabled={busy} value={choices[change.changeId] ?? 'Automatic'} onChange={e => { setChoices(old => ({ ...old, [change.changeId]: e.target.value as WorkspaceResolution['choice'] })); transaction.current = ''; }}><option value="Automatic">Review required</option><option value="AcceptGenerated">Explicitly accept generated / adopt</option>{change.status === 'Merge' && <option value="UseMerged">Use reviewed merged code</option>}</select></label>}{['Conflict','Merge','Untracked'].includes(change.status) && /^[RB]/.test(file.templateId) && <button className="btn" type="button" disabled={busy} onClick={() => setMergeText(file.mergedContent ?? file.generatedContent)}>Review manual merge</button>}{mergeText !== null && <><textarea rows={8} aria-label="Reviewed merged source" value={mergeText} onChange={e => setMergeText(e.target.value)}/><button className="btn" type="button" disabled={busy} onClick={() => void acceptMerge()}>Validate merged source</button></>}{file.baselineContent != null && <details><summary>Previous generated ancestor</summary><pre>{file.baselineContent}</pre></details>}</div>}{file.templateId === 'SQL01' && <p className="fresh-source-notice">Review-only SQL for a separate prepared database. Metadata is already saved in the common database. Never executed by Generate or Apply.</p>}<div className="fresh-tabs" aria-label="Source view">{(['compare', 'original', 'generated'] as const).map(tab => <button type="button" key={tab} className={`btn ${view === tab ? 'primary' : ''}`} aria-pressed={view === tab} onClick={() => setView(tab)}>{tab[0].toUpperCase() + tab.slice(1)}</button>)}</div>{view === 'compare' ? <SourceCompare file={shownFile ?? file}/> : <pre className="fresh-full-source" tabIndex={0}>{view === 'original' ? file.originalContent ?? 'No original file.' : shownFile?.generatedContent ?? file.generatedContent}</pre>}</> : <p>Select a file to compare.</p>}</section></div>
        {!!preview.registrations?.length && <details className="fresh-notes fresh-registrations" open={preview.registrations.some(d => d.status === 'Conflict' || d.status === 'Blocked')}><summary>Shared registration / metadata SQL ({preview.registrations.length} decisions) — {preview.registrations.filter(d => d.status === 'Blocked' || d.status === 'Conflict').length} blocked/conflict</summary><ul>{preview.registrations.map((decision, index) => <li key={`${decision.relativePath}-${index}`}><strong className={`fresh-registration-${decision.status.toLowerCase()}`}>{decision.status}</strong> · {decision.relativePath}<div>{decision.message}</div>{!!decision.dependencies.length && <details><summary>Prerequisites ({decision.dependencies.length})</summary><ul>{decision.dependencies.map(path => <li key={path}>{path}</li>)}</ul></details>}</li>)}</ul>{preview.hostFingerprint && <small>Preview fingerprint: <code>{preview.hostFingerprint}</code></small>}</details>}
        {approval && <div className="fresh-approval"><button className="btn" type="button" disabled={busy} onClick={() => { setApprovedIds(approval.changes.filter(c => actionable(c.status) && !c.relativePath.startsWith("database/Review/GeneratedMetadata/")).map(c => c.changeId)); transaction.current = ""; }}>Select coherent module changes</button><button className="btn" type="button" disabled={busy} onClick={() => { setApprovedIds([]); transaction.current = ""; }}>Clear selection</button><span>{approvedIds.length} selected · SQL01 optional</span>{approval.diagnostics.length > 0 && <details open><summary>Apply readiness ({approval.diagnostics.length} diagnostics)</summary><ul>{approval.diagnostics.map((d, i) => <li key={i}>{d.code}: {d.message}</li>)}</ul></details>}</div>}
        {!!preview.reviewNotes.length && <details className="fresh-notes"><summary>Metadata review notes ({preview.reviewNotes.length})</summary><ul>{preview.reviewNotes.map(note => <li key={note}>{note}</li>)}</ul></details>}
      </> : <div className="fresh-placeholder">{busy ? 'Generating standard CRUD preview files…' : 'Choose a saved page and Generate. The selected project is read, never modified by this preview.'}</div>}
      {receipt && <p role="status">{receipt.state}: {receipt.transactionId} · Created {receipt.created}, updated {receipt.updated}. {receipt.buildStatus}</p>}
      {active && rollbackWorkspace === active.workspaceId && history.length > 0 && <div className="fresh-approval"><h4>Fresh transaction history</h4>{history.map(h => <div key={h.transactionId}>{h.transactionId} · {h.state} · {h.startedUtc} {h.state === 'Committed' && <button type="button" className="btn" disabled={busy} onClick={() => void previewRollback(h.transactionId)}>Review complete rollback</button>}</div>)}</div>}
      {rollback && active?.workspaceId === rollbackWorkspace && <div className="fresh-approval"><h4>Complete rollback preview</h4><ul>{rollback.paths.map(path => <li key={path}>{path}{rollback.conflicts.includes(path) ? ' — Conflict' : ''}</li>)}</ul><button type="button" className="btn" disabled={busy || rollback.conflicts.length > 0} onClick={() => void restore()}>Restore complete operation</button><p>Rollback restores files and ownership only, not the database.</p></div>}
      <div className="fresh-footer"><span>{preview?.canApply ? 'Apply writes reviewed changes to the selected target folder; originals are backed up.' : 'Select an approved target folder and resolve the listed errors before Apply.'}</span><button type="button" className="btn" disabled={busy || !active} onClick={() => void refreshHistory()}>History</button><button type="button" className="btn" disabled={busy || !active} onClick={() => void recover()}>Recover</button><button type="button" className="btn primary" disabled={!ready} onClick={() => void apply()}>Apply Selected ({approvedIds.length})</button><button type="button" className="btn" disabled={busy} onClick={onClose}>Close</button></div>
    </div>
  </Modal>;
}
