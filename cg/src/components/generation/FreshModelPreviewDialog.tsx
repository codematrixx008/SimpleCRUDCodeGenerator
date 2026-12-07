import { useEffect, useMemo, useRef, useState } from 'react';
import { designerApi } from '../../api/designerApi';
import { previewFreshModels, applyFreshPreview, resolveFreshPreview } from '../../api/freshModelPreviewApi';
import { workspaceApi } from '../../api/workspaceApi';
import { downloadBlob } from '../../lib/download';
import { actionable, requiresExplicit, selectionReady } from '../../model/freshWorkspaceApproval';
import type { WorkspaceChangeSet, WorkspaceHistory, WorkspaceReceipt, WorkspaceResolution, WorkspaceRollbackPreview } from '../../models/generation/Workspace';
import { getApiFailure } from '../../util/httpClient';
import { useWorkspaceSession } from '../../workspace/WorkspaceSession';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import type { ModelPreviewChange, WorkspaceModelPreview } from '../../models/generation/FreshModelPreview';
import FileExplorer from '../fileReview/FileExplorer';
import FileComparer from '../fileReview/FileComparer';
import SourceViewer from '../fileReview/SourceViewer';
import ReviewDockWorkspace from '../layout/ReviewDockWorkspace';
import Modal from '../ui/Modal';
import { Icon } from '../ui/icons';
import './freshModelPreview.css';
import { generationIssues } from '../../model/generationReview';
import { ReviewSummary, ReviewIssues, ReviewDetails } from '../changeManagement/ReviewCenter';

export default function FreshModelPreviewDialog({ initialPageId, initialTemplateId, onClose }: { initialPageId?: number | null; initialTemplateId?: string; onClose: () => void }) {
  const { active, refresh } = useWorkspaceSession();
  const [maximized, setMaximized] = useState(false);
  const [pages, setPages] = useState<DesignerPage[]>([]);
  const [pageId, setPageId] = useState<number>(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [preview, setPreview] = useState<WorkspaceModelPreview | null>(null);
  const [selected, setSelected] = useState('');
  const [showUnchanged, setShowUnchanged] = useState(!!initialTemplateId);
  const [view, setView] = useState<'compare' | 'original' | 'generated'>('compare');
  const [approvedIds, setApprovedIds] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, WorkspaceResolution['choice']>>({});
  const [mergeText, setMergeText] = useState<string | null>(null);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [explorerRevision, setExplorerRevision] = useState(0);
  const [copyMessage, setCopyMessage] = useState('');
  const [reviewRequest, setReviewRequest] = useState(0);
  const [historyOpen, setHistoryOpen] = useState(false);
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
      setPageId(initialPageId!=null?(eligible.some(p=>p.PageID===initialPageId)?initialPageId:0):eligible[0]?.PageID??0);
      if(initialPageId!=null&&!eligible.some(p=>p.PageID===initialPageId))setError('Requested design is no longer available. Select a valid saved design explicitly.');
    }).catch((e: unknown) => { if (current) setError(getApiFailure(e).message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; request.current?.abort(); };
  }, [initialPageId]);
  useEffect(() => {
    const dismiss = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      document.querySelectorAll<HTMLDetailsElement>('.gux-workspace .gux-menu[open]').forEach(menu => {
        if (!menu.contains(target)) menu.open=false;
      });
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key==='Escape') document.querySelectorAll<HTMLDetailsElement>('.gux-workspace .gux-menu[open]').forEach(menu=>{menu.open=false;menu.querySelector('summary')?.focus();});
    };
    document.addEventListener('pointerdown',dismiss); document.addEventListener('keydown',escape);
    return ()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',escape);};
  }, []);
  const clear = () => { setPreview(null); setSelected(''); setError(''); setApprovedIds([]); setChoices({}); setMergeText(null); setReviewOpen(false); setReviewRequest(0); setCopyMessage(''); transaction.current = ''; };
  const generate = async () => {
    if (!active || busy || !pageId) return;
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    clear(); setReceipt(null); setHistoryOpen(false); setBusy(true); setView('compare');
    try {
      const result = await previewFreshModels(active, pageId, controller.signal);
      if (controller.signal.aborted) return;
      if (result.workspaceId !== active.workspaceId || result.workspaceRevision !== active.revision || result.pageId !== pageId || !result.approval) throw new Error('Unexpected preview identity. Generate again.');
      setPreview(result);
      const matches = initialTemplateId ? result.files.filter(f => f.templateId === initialTemplateId) : [];
      if (initialTemplateId && matches.length !== 1) { setError(matches.length ? 'Several matching artifacts exist; select the intended file.' : 'The requested artifact is not available in this generation plan.'); setSelected(''); }
      else { const first = matches[0] ?? result.files.find(f=>f.status!=='Unchanged') ?? result.files[0]; setSelected(first?.relativePath ?? ''); if(first?.status==='Unchanged') setShowUnchanged(true); }
    } catch (e) { if (!controller.signal.aborted) setError(getApiFailure(e).message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const visible = useMemo(() => (preview?.files ?? []).filter(f => showUnchanged || f.status !== 'Unchanged'), [preview, showUnchanged]);
  const file = visible.find(f => f.relativePath === selected) ?? (initialTemplateId ? undefined : visible[0]);
  const count = (status: ModelPreviewChange['status']) => preview?.files.filter(f => f.status === status).length ?? 0;
  const stale = preview && (!active || preview.workspaceId !== active.workspaceId || preview.workspaceRevision !== active.revision);
  const approval = preview?.approval;
  const change = approval?.changes.find(c => c.changeId === file?.changeId);
  const ready = !!preview?.canApply && !stale && !busy && selectionReady(approval, approvedIds, choices);
  const issues = useMemo(() => preview ? generationIssues(preview, approvedIds, choices) : [], [preview, approvedIds, choices]);
  const blocking = issues.filter(i=>i.severity==='blocking').length;
  const actionCount = issues.filter(i=>i.severity==='action').length;
  const warningCount = issues.filter(i=>i.severity==='warning').length;
  const download = async (selectedFile = false) => {
    if (!approval || stale || busy || selectedFile && (!change || change.operation === 'Retire')) return;
    setBusy(true); setError('');
    try {
      if (selectedFile && change) downloadBlob(change.relativePath.split('/').pop() ?? 'source', await workspaceApi.downloadFile(approval, change.changeId));
      else downloadBlob('SmartOffice-generated.zip', await workspaceApi.download(approval));
    } catch(e) { setError(getApiFailure(e).message); } finally { setBusy(false); }
  };
  const refreshHistory = async () => {
    if (!active) return;
    setError(''); setBusy(true); setRollback(null); setHistoryOpen(true);
    try { setHistory((await workspaceApi.history(active.workspaceId)).filter(h => h.scope === 'FreshAR02' || h.scope === 'BootstrapCopy' || h.scope === 'BootstrapRollback' || h.scope === 'BootstrapImported')); setRollbackWorkspace(active.workspaceId); }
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
    try { setReceipt(await workspaceApi.rollback(active.workspaceId, rollback, rollbackTransaction.current)); setRollback(null); clear(); setHistory([]); await refresh(); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const recover = async () => {
    if (!active || busy || !window.confirm('Recover interrupted transactions in the selected workspace? Conflicting developer changes will not be overwritten.')) return;
    setBusy(true); setError('');
    try { await workspaceApi.recover(active.workspaceId); clear(); setRollback(null); setHistory([]); await refresh(); }
    catch (e) { setError(getApiFailure(e).message); }
    finally { setBusy(false); }
  };
  const selectFile = (path: string) => { setSelected(path); setMergeText(null); setReviewOpen(false); setCopyMessage(''); };
  const navigateIssue = (path: string) => { if (preview?.files.some(f=>f.relativePath===path)) { if(preview.files.find(f=>f.relativePath===path)?.status==='Unchanged') setShowUnchanged(true); selectFile(path); setExplorerRevision(n=>n+1); setReviewOpen(true); setView('compare'); } };
  const copySource = (content: string|null) => { if(content!==null) void Promise.resolve().then(()=>navigator.clipboard.writeText(content)).then(()=>setCopyMessage('Copied')).catch(()=>setCopyMessage('Copy unavailable; select source text manually.')); };
  const selectId = (id: string, checked: boolean) => { setApprovedIds(old => checked ? [...new Set([...old, id])] : old.filter(x => x !== id)); transaction.current = ''; };
  const shownFile = file && change && choices[change.changeId] === 'UseMerged' && file.mergedContent != null ? { ...file, generatedContent: file.mergedContent } : file;
  const reviewStatus = count('Untracked')+count('Conflict')+count('DeletedExternally');
  const actualView = file?.originalContent === null ? 'generated' : file?.status==='Unchanged' || file?.status==='PreserveDeveloperChange' ? (view==='generated'?'generated':'original') : view;
  const details = preview ? [
    {label:'Shared registration / metadata SQL',count:preview.registrations?.length??0,content:<ul>{(preview.registrations??[]).map((r,i)=><li key={i}><strong>{r.status}</strong> · {r.relativePath}<div>{r.message}</div>{r.dependencies.length>0&&<details><summary>Prerequisites ({r.dependencies.length})</summary><ul>{r.dependencies.map((d,j)=><li key={j}>{d}</li>)}</ul></details>}</li>)}</ul>},
    {label:'Metadata review notes',count:preview.reviewNotes.length,content:<ul>{preview.reviewNotes.map((note,i)=><li key={i}>{note}</li>)}</ul>},
    {label:'Apply readiness checks',count:approval?.diagnostics.length??0,content:<ul>{approval?.diagnostics.map((d,i)=><li key={i}>{d.severity} · {d.code}: {d.message}</li>)}</ul>},
    {label:'Technical information',content:<div>AR03 · Standard CRUD{preview.hostFingerprint&&<p>Preview fingerprint: <code>{preview.hostFingerprint}</code></p>}<p>Metadata revision: {preview.metadataRevision}</p><p>SQL01 is optional and never executed by Generate or Apply.</p></div>},
  ] : [];
  return <Modal wide className="generation-workspace gux-workspace" maximized={maximized} labelId="fresh-preview-title" onClose={() => { if (!busy) onClose(); }}>
    <div className="modal-head generation-titlebar"><h3 id="fresh-preview-title">Generate Project</h3><div className="generation-window-actions"><button type="button" className="icon-btn" aria-label={maximized ? 'Restore window' : 'Maximize window'} title={maximized ? 'Restore window' : 'Maximize window'} onClick={() => setMaximized(value => !value)}><Icon name={maximized ? 'collapse' : 'fit'}/></button><button type="button" className="icon-btn" disabled={busy} onClick={onClose} aria-label="Close" title="Close"><Icon name="x"/></button></div></div>
    <div className="fresh-preview">
      <div className="fresh-toolbar gux-main-toolbar"><div className="gux-target" title={active?.rootPath}><Icon name="folder"/><strong>{active?.name ?? 'No active project'}</strong><code>{active?.rootPath ?? 'Configure a project first.'}</code></div><label className="gux-page-label" htmlFor="fresh-page">Page</label><select id="fresh-page" data-initial-focus value={pageId} disabled={loading || busy} onChange={e => { clear(); setPageId(Number(e.target.value)); }}><option value={0}>Select saved page</option>{pages.map(p => <option key={p.PageID} value={p.PageID}>{p.PageTitle || p.PageName} ({p.PageID})</option>)}</select><button type="button" className="btn primary" disabled={loading || busy || !pageId || active?.mode !== 'Existing'} onClick={() => void generate()}>{busy ? 'Working…' : 'Generate / Refresh'}</button><span role="status" className="gux-operation-status">{loading?'Loading…':busy?'Operation in progress':preview?'Preview ready':'Final Save before generating'}</span><details className="gux-menu gux-align-right"><summary aria-label="Project actions" title="Project actions">⋯</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest("button")) e.currentTarget.closest("details")?.removeAttribute("open")}}><strong>Project information</strong><code>{active?.rootPath}</code><small>AR03 · Standard CRUD · metadata SQL preview</small><button className="btn" disabled={!approval||!!stale||busy} onClick={()=>void download()}>Download ZIP</button><button className="btn" disabled={busy||!active} onClick={()=>void refreshHistory()}>History</button><button className="btn" disabled={busy||!active} onClick={()=>void recover()}>Recover</button></div></details>{(error||active?.readiness==='RecoveryRequired')&&<button className="btn" disabled={busy||!active} onClick={()=>void recover()}>Recover</button>}</div>
      <div className="generation-content">
      {error && <p role="alert" className="ws-error fresh-error">{error}</p>}
      {stale && <p role="alert">Workspace changed. Generate a new preview.</p>}
      {receipt && <div role="status">{receipt.state}: Created {receipt.created}, updated {receipt.updated}. {receipt.buildStatus}<details><summary>Transaction details</summary>{receipt.transactionId}</details></div>}
      {preview && !stale ? <>
        <div className="fresh-summary"><strong>{preview.files.length} files</strong>{count('New')>0&&<span className="fresh-mark new">+ {count('New')} New</span>}{count('Modified')>0&&<span className="fresh-mark modified">M {count('Modified')} Modified</span>}{reviewStatus>0&&<span className="fresh-mark untracked">! {reviewStatus} Review required</span>}{count('Merge')>0&&<span>⇄ {count('Merge')} Merge</span>}{count('Retire')>0&&<span className="fresh-mark removed">− {count('Retire')} Removed</span>}{count('PreserveDeveloperChange')>0&&<span>✓ {count('PreserveDeveloperChange')} Preserved</span>}{count('Unchanged')>0&&<span className="fresh-mark unchanged">{count('Unchanged')} Unchanged</span>}{blocking>0&&<strong className="gux-severity-blocking" role="alert">{blocking} blocking issues</strong>}</div>
        <ReviewDockWorkspace storageKey="crud-preview-docks-gux-v1" defaultBottomPinned={false} attentionPanel={blocking||reviewRequest?'issues':undefined} attentionRevision={reviewRequest} explorerLabel={`Changes (${visible.length})`} outputLabel={`Review Center${actionCount||warningCount||blocking?` · ${issues.length} issues`:''}`} panels={[
          {id:'summary',label:'Summary',content:<ReviewSummary files={preview.files.length} selected={approvedIds.length} ready={ready} issues={issues}/>},
          {id:'issues',label:`Issues${issues.length?` (${issues.length})`:''}`,content:<ReviewIssues issues={issues} onNavigate={navigateIssue} canNavigate={path=>preview.files.some(f=>f.relativePath===path)}/>},
          {id:'details',label:'Details',content:<ReviewDetails groups={details}/>},
        ]} explorer={<FileExplorer key={explorerRevision} files={visible} selected={file?.relativePath ?? ''} onSelect={selectFile} initiallyExpanded compact showUnchanged={showUnchanged} onShowUnchanged={value=>{setShowUnchanged(value);if(!value&&file?.status==='Unchanged'){selectFile(preview.files.find(f=>f.status!=='Unchanged')?.relativePath??'');}}}/> }>
          <section className="fresh-inspector" aria-label="File preview">{file ? <>
            <div className="fresh-file-head gux-file-head"><strong title={file.relativePath}>{file.relativePath.split('/').pop()}</strong><span className={`fresh-mark ${file.status.toLowerCase()}`}>{requiresExplicit(file.status)?(change&&(choices[change.changeId]==='AcceptGenerated'||choices[change.changeId]==='UseMerged')?'Resolution selected':'Review required'):file.status==='Retire'?'Removed':file.status}</span><details className="gux-menu gux-align-right"><summary title="File actions" aria-label="File actions">⋯</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest("button")) e.currentTarget.closest("details")?.removeAttribute("open")}}><code>{file.relativePath}</code><small>{file.templateId} · Ownership: {file.ownership??'Unknown'}</small><button className="btn" disabled={file.originalContent===null} onClick={()=>copySource(file.originalContent)}>Copy original</button><button className="btn" onClick={()=>copySource(shownFile?.generatedContent??file.generatedContent)}>Copy generated</button>{change&&change.operation!=='Retire'&&<button className="btn" disabled={busy||!!stale} onClick={()=>void download(true)}>Download generated file</button>}</div></details></div>
            <div className="fresh-tabs gux-source-toolbar" aria-label="Source view">{(file.originalContent===null?(['generated'] as const):file.status==='Unchanged'||file.status==='PreserveDeveloperChange'?(['original','generated'] as const):(['compare','original','generated'] as const)).map(tab=><button type="button" key={tab} className={`btn ${actualView===tab?'primary':''}`} aria-pressed={actualView===tab} onClick={()=>setView(tab)}>{tab[0].toUpperCase()+tab.slice(1)}</button>)}<span className="gux-spacer"/><span role="status" className="gux-copy-message">{copyMessage}</span>{change&&actionable(change.status)&&<><label className="gux-include"><input type="checkbox" disabled={busy} checked={approvedIds.includes(change.changeId)} onChange={e=>selectId(change.changeId,e.target.checked)}/> Include in Apply</label><button className="btn" aria-expanded={reviewOpen} onClick={()=>setReviewOpen(v=>!v)}>{requiresExplicit(change.status)?'Review':'Properties'} <Icon name="chevronDown"/></button></>}</div>
            {reviewOpen&&change&&actionable(change.status)&&<div className="fresh-approval gux-file-review"><span>Ownership: {file.ownership??'Unknown'} · {file.templateId} · {file.status}</span>{requiresExplicit(change.status)&&<label>Resolution <select disabled={busy} value={choices[change.changeId]??'Automatic'} onChange={e=>{setChoices(old=>({...old,[change.changeId]:e.target.value as WorkspaceResolution['choice']}));transaction.current='';}}><option value="Automatic">Review required</option><option value="AcceptGenerated">Explicitly accept generated / adopt</option>{change.status==='Merge'&&<option value="UseMerged">Use reviewed merged code</option>}</select></label>}{['Conflict','Merge','Untracked'].includes(change.status)&&/^[RB]/.test(file.templateId)&&<button className="btn" type="button" disabled={busy} onClick={()=>setMergeText(file.mergedContent??file.generatedContent)}>Review manual merge</button>}{mergeText!==null&&<><textarea rows={8} aria-label="Reviewed merged source" value={mergeText} onChange={e=>setMergeText(e.target.value)}/><button className="btn" disabled={busy} onClick={()=>void acceptMerge()}>Validate merged source</button><button className="btn" disabled={busy} onClick={()=>setMergeText(null)}>Cancel merge edit</button></>}{file.baselineContent!=null&&<details><summary>Previous generated ancestor</summary><pre>{file.baselineContent}</pre></details>}</div>}
            {file.templateId === 'SQL01'&&<p className="fresh-source-notice">Review-only SQL for a separate prepared database. Metadata is already saved in the common database. Never executed by Generate or Apply.</p>}
            {actualView==='compare'?<FileComparer compact original={file.originalContent} generated={shownFile?.generatedContent??file.generatedContent}/>:<SourceViewer compact content={actualView==='original'?file.originalContent:shownFile?.generatedContent??file.generatedContent}/>}
          </>:<p>Select a file to compare.</p>}</section>
        </ReviewDockWorkspace>
      </> : <div className="fresh-placeholder generation-ready"><Icon name="file"/><strong>{busy?'Working…':'Ready to generate'}</strong><span>{busy?'Waiting for the current operation.':'Select a saved page and Generate. Preview does not modify the target project.'}</span></div>}
      {historyOpen&&active&&<section className="gux-history"><div className="gux-history-head"><strong>Transaction history</strong><button className="btn" onClick={()=>{setHistoryOpen(false);setRollback(null)}}>Close history</button></div>{rollbackWorkspace===active.workspaceId&&history.length>0?history.map(h=><div key={h.transactionId}>{h.transactionId} · {h.state} · {h.startedUtc} {h.state==='Committed'&&h.scope!=='BootstrapRollback'&&<button type="button" className="btn" disabled={busy} onClick={()=>void previewRollback(h.transactionId)}>Review complete rollback</button>}</div>):<p>{busy?'Loading…':'No matching transaction history.'}</p>}{rollback&&active.workspaceId===rollbackWorkspace&&<div><h4>Complete rollback preview</h4><ul>{rollback.paths.map(path=><li key={path}>{path}{rollback.conflicts.includes(path)?' — Conflict':''}</li>)}</ul><button type="button" className="btn" disabled={busy||rollback.conflicts.length>0} onClick={()=>void restore()}>Restore complete operation</button><p>Rollback restores files and ownership only, not the database.</p></div>}</section>}
      </div>
      <div className="fresh-footer"><span role="status">{stale?'Refresh required':busy?'Working…':ready?`${approvedIds.length} selected — ready to apply`:blocking?'Apply blocked — see Issues':approvedIds.length?`${approvedIds.length} selected — review required`:preview?'Select changes to Apply':'Ready'}</span>{approval&&<details className="gux-menu gux-align-right gux-menu-up"><summary>Selection ▾</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest("button")) e.currentTarget.closest("details")?.removeAttribute("open")}}><button className="btn" disabled={busy||!!stale} onClick={()=>{setApprovedIds(approval.changes.filter(c=>actionable(c.status)&&!c.relativePath.startsWith("database/Review/GeneratedMetadata/")).map(c=>c.changeId));transaction.current="";}}>Select coherent module changes</button><button className="btn" disabled={busy} onClick={()=>{setApprovedIds([]);transaction.current="";}}>Clear selection</button><small>SQL01 optional</small></div></details>}{preview&&!stale&&<button className="btn" disabled={busy} onClick={()=>setReviewRequest(n=>n+1)}>Review Changes</button>}<button type="button" className="btn primary" disabled={!ready} onClick={()=>void apply()}>Apply Selected ({approvedIds.length})</button><button type="button" className="btn" disabled={busy} onClick={onClose}>Close</button></div>
    </div>
  </Modal>;
}
