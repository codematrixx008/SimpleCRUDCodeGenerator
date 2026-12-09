import { useEffect, useMemo, useRef, useState } from 'react';
import { previewProjectChanges, applyFreshPreview, resolveFreshPreview, inspectGenerationOnlyScope, previewGenerationOnly, publishGenerationOnly, downloadGenerationOnly, generationOnlyAction, resolveGenerationOnly } from '../../api/freshModelPreviewApi';
import { workspaceApi } from '../../api/workspaceApi';
import { downloadBlob } from '../../lib/download';
import { actionable, requiresExplicit, selectionReady, selectProjectChange, selectEligibleProjectChanges } from '../../model/freshWorkspaceApproval';
import type { WorkspaceChangeSet, WorkspaceHistory, WorkspaceReceipt, WorkspaceResolution, WorkspaceRollbackPreview } from '../../models/generation/Workspace';
import { getApiFailure } from '../../util/httpClient';
import { useWorkspaceSession } from '../../workspace/WorkspaceSession';
import type { ModelPreviewChange, WorkspaceModelPreview, GenerationOnlyPlan, GenerationOnlyIntent } from '../../models/generation/FreshModelPreview';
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
  const [outputIntent, setOutputIntent] = useState<GenerationOnlyIntent>({scope:'WorkspaceChanges', includePageIds: []});
  const [outputActions,setOutputActions] = useState<{openFolder?:boolean;openContainingFolder?:boolean;openVsCode?:boolean}>({});
  useEffect(()=>{let alive=true;setOutputActions({});if(active?.mode==='GenerationOnly')void generationOnlyAction(active,'Capabilities').then(r=>{if(alive)setOutputActions(r)}).catch(()=>{});return()=>{alive=false}},[active?.workspaceId,active?.revision,active?.mode]);
  const [outputScopeOpen, setOutputScopeOpen] = useState(false);
  const [outputPlan, setOutputPlan] = useState<GenerationOnlyPlan | null>(null);
  const [includePage, setIncludePage] = useState(initialPageId == null ? '' : String(initialPageId));
  const [focusPage, setFocusPage] = useState<number | null>(initialPageId ?? null);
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
  useEffect(() => () => request.current?.abort(), []);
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
  const generate = async (keepReceipt = false) => {
    if (!active || busy || active.mode !== 'Existing') return;
    request.current?.abort();
    const controller = new AbortController(); request.current = controller;
    clear(); if (!keepReceipt) setReceipt(null); setHistoryOpen(false); setBusy(true); setView('compare');
    try {
      const result = await previewProjectChanges(active, controller.signal);
      if (controller.signal.aborted) return;
      if (result.workspaceId !== active.workspaceId || result.workspaceRevision !== active.revision || result.scope !== 'Project' || result.pageId != null || !result.approval) throw new Error('Unexpected preview identity. Generate again.');
      setPreview(result);
      const belongs = (f: ModelPreviewChange) => f.ownerDesignPageId === focusPage || (f.contributorPageIds ?? []).includes(focusPage ?? -1);
      const focused = focusPage == null ? result.files : result.files.filter(belongs);
      if (focusPage != null && !result.designs?.some(d=>d.pageId===focusPage)) setFocusPage(null);
      const matches = initialTemplateId ? focused.filter(f => f.templateId === initialTemplateId) : [];
      const first = matches[0] ?? focused.find(f=>f.status!=='Unchanged') ?? focused[0] ?? result.files.find(f=>f.status!=='Unchanged');
      setSelected(first?.relativePath ?? ''); if(first?.status==='Unchanged' && initialTemplateId) setShowUnchanged(true);
    } catch (e) { if (!controller.signal.aborted) setError(getApiFailure(e).message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const visible = useMemo(() => (preview?.files ?? []).filter(f => (showUnchanged || f.status !== 'Unchanged') && (focusPage == null || f.ownerDesignPageId === focusPage || (f.contributorPageIds ?? []).includes(focusPage))), [preview, showUnchanged, focusPage]);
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
    try { setHistory((await workspaceApi.history(active.workspaceId)).filter(h => active.mode==='GenerationOnly' ? h.scope==='GenerationOnly' : h.scope === 'FreshAR02' || h.scope === 'BootstrapCopy' || h.scope === 'BootstrapRollback' || h.scope === 'BootstrapImported')); setRollbackWorkspace(active.workspaceId); }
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
      setReceipt(result); clear(); await generate(true);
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
  const navigateIssue = (path: string) => { if (preview?.files.some(f=>f.relativePath===path)) { if(preview.files.find(f=>f.relativePath===path)?.status==='Unchanged') setShowUnchanged(true); setFocusPage(null); selectFile(path); setExplorerRevision(n=>n+1); setReviewOpen(true); setView('compare'); } };
  const copySource = (content: string|null) => { if(content!==null) void Promise.resolve().then(()=>navigator.clipboard.writeText(content)).then(()=>setCopyMessage('Copied')).catch(()=>setCopyMessage('Copy unavailable; select source text manually.')); };
  const selectId = (id: string, checked: boolean) => {
    if(approval) setApprovedIds(old=>{
      const c=approval.changes.find(change=>change.changeId===id);
      if(active?.mode==='GenerationOnly'&&c&&!actionable(c.status))return checked?[...new Set([...old,id])]:old.filter(x=>x!==id);
      return selectProjectChange(approval,old,id,checked);
    });transaction.current='';
  };
  const shownFile = file && change && choices[change.changeId] === 'UseMerged' && file.mergedContent != null ? { ...file, generatedContent: file.mergedContent } : file;
  const reviewStatus = count('Untracked')+count('Conflict')+count('DeletedExternally');
  const actualView = file?.originalContent === null ? 'generated' : file?.status==='Unchanged' || file?.status==='PreserveDeveloperChange' ? (view==='generated'?'generated':'original') : view;
  const details = preview ? [
    {label:'Project design scope',count:preview.designs?.length??0,content:<ul>{(preview.designs??[]).map(d=><li key={d.pageId}><strong>{d.pageKey}</strong> · {d.status} — {d.reason}</li>)}</ul>},
    {label:'Dependency read graph',count:preview.dependencies?.length??0,content:<ul>{(preview.dependencies??[]).map((d,i)=><li key={i}>{d.from} → {d.to} · {d.kind}</li>)}</ul>},
    {label:'Coherent change groups',count:approval?.groups?.length??0,content:<ul>{(approval?.groups??[]).map((g,i)=><li key={g.groupId}>Group {i+1} · {g.changeIds.length} files · Pages {g.pageIds.join(', ')||'SQL review only'}</li>)}</ul>},
    {label:'Shared registration / metadata SQL',count:preview.registrations?.length??0,content:<ul>{(preview.registrations??[]).map((r,i)=><li key={i}><strong>{r.status}</strong> · {r.relativePath}<div>{r.message}</div>{r.dependencies.length>0&&<details><summary>Prerequisites ({r.dependencies.length})</summary><ul>{r.dependencies.map((d,j)=><li key={j}>{d}</li>)}</ul></details>}</li>)}</ul>},
    {label:'Metadata review notes',count:preview.reviewNotes.length,content:<ul>{preview.reviewNotes.map((note,i)=><li key={i}>{note}</li>)}</ul>},
    {label:'Apply readiness checks',count:approval?.diagnostics.length??0,content:<ul>{approval?.diagnostics.map((d,i)=><li key={i}>{d.severity} · {d.code}: {d.message}</li>)}</ul>},
    {label:'Technical information',content:<div>AR03 · Standard CRUD{preview.hostFingerprint&&<p>Preview fingerprint: <code>{preview.hostFingerprint}</code></p>}<p>Metadata revision: {preview.metadataRevision}</p><p>Scope: active workspace’s configured committed metadata catalog. No menu-based or open-tab filtering. Existing unowned files require explicit review.</p><p>SQL01 is optional and never executed by Generate or Apply.</p></div>},
  ] : [];
  // Generation Only uses a distinct retained approval and publication route.
  const generateOutput = async (intent: GenerationOnlyIntent = outputIntent, selectPrepared = false) => {
    if (!active || active.mode !== 'GenerationOnly' || busy) return;
    request.current?.abort(); const controller = new AbortController(); request.current = controller;
    clear(); setOutputPlan(null); setBusy(true);
    try {
      const result = await previewGenerationOnly(active, intent, controller.signal);
      if (controller.signal.aborted) return;
      if (result.workspaceId !== active.workspaceId || result.workspaceRevision !== active.revision || result.mode !== 'GenerationOnly' || result.scope !== 'Project' || result.canApply || ((result.canExport || result.canPublish) && !result.approval) || (result.approval && (result.approval.workspaceId !== active.workspaceId || result.approval.workspaceRevision !== active.revision)) || !result.outputPlan || result.targetIntegrationStatus !== 'NotVerified') throw new Error('Unexpected output preview identity. Generate again.');
      setPreview(result); setFocusPage(null); setOutputScopeOpen(false); setOutputPlan(result.outputPlan); setSelected((result.files.find(f=>f.status!=='Unchanged') ?? result.files[0])?.relativePath ?? ''); setView('generated');
      setOutputIntent(intent); if(selectPrepared && result.approval) setApprovedIds(selectEligibleProjectChanges(result.approval));
    } catch (e) { if (!controller.signal.aborted) setError(getApiFailure(e).message); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  };
  const reviewOutputSelection = () => {
    if(!approval) return;
    let pageIds = [...new Set([...(approval.groups ?? []).filter(g=>g.changeIds.some(id=>approvedIds.includes(id))).flatMap(g=>g.pageIds),...(preview?.files??[]).filter(f=>f.changeId&&approvedIds.includes(f.changeId)).flatMap(f=>f.ownerDesignPageId?[f.ownerDesignPageId]:[])])];
    if(!pageIds.length && approvedIds.some(id=>approval.changes.find(c=>c.changeId===id)?.groupId==='output-descriptors')) pageIds=outputPlan?.roots.map(r=>r.pageId)??[];
    if(pageIds.length) void generateOutput({...outputIntent,selectedPageIds:pageIds,includeSql:approval.changes.some(c=>approvedIds.includes(c.changeId)&&c.relativePath.startsWith('database/Review/'))},true);
  };
  const outputHasRename = !!approval?.changes.some(c=>c.operation==='Retire');
  const outputReady = !!preview?.canPublish && !stale && !busy && !approval?.changes.some(c=>actionable(c.status)&&!approvedIds.includes(c.changeId)) && selectionReady(approval,approvedIds,choices) && !approval?.changes.some(c=>approvedIds.includes(c.changeId)&&c.operation==='Retire'&&choices[c.changeId]!=='AcceptGenerated');
  const outputFile = file;
  const outputChange = approval?.changes.find(c=>c.changeId===outputFile?.changeId);
  const outputDownload = async (kind:'file'|'selected'|'all') => {
    if (!approval || !preview?.canExport || stale || busy || kind==='file'&&(!outputChange||outputChange.operation==='Retire') || kind==='selected'&&!approvedIds.length) return;
    setBusy(true);setError('');
    try { const blob=await downloadGenerationOnly(approval,kind==='file'?outputChange?.changeId:undefined,kind==='selected'?approvedIds:undefined);
      downloadBlob(kind==='file'?(outputFile?.relativePath.split('/').pop()??'source'):'SmartOffice-generated.zip',blob);
    } catch(e) { setError(getApiFailure(e).message); } finally {setBusy(false);}
  };
  const openOutput = async (action:'OpenFolder'|'OpenVSCode'|'OpenContainingFolder'|'FilePath') => {
    const needsFile=action==='OpenContainingFolder'||action==='FilePath';
    if (!active||busy||(needsFile&&(!approval||!outputChange||stale))) return;
    setError('');setBusy(true);
    try { const result=await generationOnlyAction(active,action,needsFile?(approval ?? undefined):undefined,needsFile?outputChange?.changeId:undefined);
      if(action==='FilePath'&&result.fullPath) await copySource(result.fullPath);
      else if(!result.launched)throw new Error('Output action not completed. Copy the output path instead.'); }
    catch(e){setError(getApiFailure(e).message);}finally{setBusy(false);}
  };
  const acceptOutputMerge = async (reviewedText: string | null = mergeText, reset = false) => {
    if(!approval||!outputChange||!reset&&reviewedText===null||stale||busy) return;
    setBusy(true);setError('');
    try {
      const next=await resolveGenerationOnly(approval,reset?{changeId:outputChange.changeId,choice:'AcceptGenerated'}:{changeId:outputChange.changeId,choice:'ReviewedMerge',mergedContent:reviewedText??undefined});
      const merged=next.changes.find(c=>c.changeId===outputChange.changeId);
      if(next.workspaceId!==approval.workspaceId||next.workspaceRevision!==approval.workspaceRevision||!merged||!reset&&(merged.status!=='Merge'||merged.mergedContent==null)) throw new Error('Unexpected merge approval. Generate again.');
      setPreview(p=>p&&({...p,approval:next,files:p.files.map(f=>{
        const c=next.changes.find(x=>x.changeId===f.changeId); if(!c)return f;
        return {...f,status:(c.status==='Create'?'New':c.status==='Update'?'Modified':c.status) as ModelPreviewChange['status'],generatedContent:c.generatedContent,generatedHash:c.generatedHash,mergedContent:c.mergedContent};
      })}));
      setChoices(old=>({...old,[outputChange.changeId]:reset?'AcceptGenerated':'UseMerged'}));setMergeText(null);setView('compare');transaction.current='';
    }catch(e){setError(getApiFailure(e).message);}finally{setBusy(false);}
  };
  const publishOutput = async () => {
    if (!outputReady || !approval || !active) return;
    if (!window.confirm(outputHasRename?'Save the reviewed changes and retire the explicitly approved owned paths? SQL files are never executed.':'Save the complete reviewed output group to the generated source folder? SQL files are never executed.')) return;
    setBusy(true);setError('');
    if (!transaction.current) transaction.current=crypto.randomUUID().replace(/-/g,'');
    try { const result=await publishGenerationOnly(approval,approvedIds,approvedIds.map(changeId=>({changeId,choice:choices[changeId]??'Automatic'})),transaction.current);
      setReceipt(result);clear();setOutputPlan(null);await refresh();
    } catch(e) {setError(getApiFailure(e).message);} finally {setBusy(false);}
  };
  const inspectOutputScope = async () => {
    if (!active || busy) return;
    request.current?.abort(); const controller = new AbortController(); request.current=controller;
    setBusy(true); clear(); setOutputPlan(null);
    try { const result=await inspectGenerationOnlyScope(active,outputIntent,controller.signal); if(!controller.signal.aborted) {setOutputPlan(result);setOutputScopeOpen(true);} }
    catch(e) { if(!controller.signal.aborted)setError(getApiFailure(e).message); }
    finally { if(!controller.signal.aborted)setBusy(false); }
  };
  const outputDetails = [
    {label:'Design scope',count:outputPlan?.roots.length??0,content:<><button className="btn" onClick={()=>setOutputScopeOpen(true)}>Manage design scope</button><ul>{outputPlan?.roots.map(root=><li key={root.pageId}>{root.pageKey} ({root.pageId}) · {root.reasons.join(', ')}</li>)}</ul></>},
    {label:'Output integration',content:<><p>Generated source only. Target integration and native compilation are not verified.</p><p>Framework profile: {preview?.emissionProfile}. The manifest describes generated bytes, not external edits.</p><p>Declared runtime dependencies must be reviewed before a specialized group can be saved or exported. SQL review files are optional and never executed.</p></>},
    ...details.map(detail=>detail.label==='Apply readiness checks'?{...detail,label:'Output readiness checks'}:detail),
  ];
  const incompleteDesigns = (preview?.projectIssues??[]).filter(i=>i.code==='OUTPUT_MODEL'||i.code==='OUTPUT_SCOPE').length;
  const outputStatus = stale?'Refresh required':busy?'Working…':outputReady?`${approvedIds.length} selected — ready to save`:incompleteDesigns?'Generation incomplete — see Issues':blocking?'Output blocked — see Issues':approvedIds.length?`${approvedIds.length} selected — review required`:preview?'Select output changes':'Ready';
  if (active?.mode === 'GenerationOnly') return <Modal wide className="generation-workspace gux-workspace" maximized={maximized} labelId="output-scope-title" onClose={() => { if (!busy) onClose(); }}>
    <div className="modal-head generation-titlebar"><h3 id="output-scope-title">Generated Output — {active.name}</h3><div className="generation-window-actions"><button className="icon-btn" aria-label={maximized?'Restore window':'Maximize window'} onClick={()=>setMaximized(v=>!v)}><Icon name={maximized?'collapse':'fit'}/></button><button className="icon-btn" disabled={busy} onClick={onClose} aria-label="Close"><Icon name="x"/></button></div></div>
    <div className="fresh-preview">
      <div className="fresh-toolbar gux-main-toolbar">
        <div className="gux-target" title={active.rootPath}><Icon name="folder"/><strong>{active.name}</strong><code>{active.rootPath}</code></div>
        <label className="gux-include">Scope <select aria-label="Scope" value={outputIntent.scope} disabled={busy} onChange={event=>{setOutputIntent(old=>({...old,scope:event.target.value as GenerationOnlyIntent['scope']}));setOutputPlan(null);clear();}}><option value="WorkspaceChanges">Workspace Changes</option><option value="AllEligible">All Eligible Designs</option><option value="IncludedOnly">Included Designs Only</option></select></label>
        <button className="btn primary" data-initial-focus disabled={busy} onClick={()=>void generateOutput({...outputIntent,selectedPageIds:undefined})}>{busy?'Working…':'Generate / Refresh'}</button>
        <button className="btn" disabled={busy} aria-expanded={outputScopeOpen} onClick={()=>setOutputScopeOpen(v=>!v)}>Design scope</button>
        <span role="status" className="gux-operation-status">{busy?'Operation in progress':preview?'Generated source preview':'Committed project metadata'}</span>
        <details className="gux-menu gux-align-right"><summary aria-label="Output actions" title="Output actions">⋯</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.closest('details')?.removeAttribute('open')}}>
          <strong>Output actions</strong><code>{active.rootPath}</code><button className="btn" disabled={busy} onClick={()=>copySource(active.rootPath)}>Copy Output Path</button>{outputActions.openFolder&&<button className="btn" disabled={busy} onClick={()=>void openOutput('OpenFolder')}>Open Folder</button>}{outputActions.openVsCode&&<button className="btn" disabled={busy} onClick={()=>void openOutput('OpenVSCode')}>Open in VS Code</button>}<button className="btn" disabled={busy} onClick={()=>void refreshHistory()}>History</button><button className="btn" disabled={busy} onClick={()=>void recover()}>Recover</button>
        </div></details>
      </div>
      <div className="generation-content">
        {receipt&&<p role="status">{receipt.state}: Created {receipt.created}, updated {receipt.updated}. {receipt.retired ? `Retired ${receipt.retired}. ` : ''}{receipt.buildStatus}</p>}
        {copyMessage&&<span role="status" className="gux-copy-message">{copyMessage}</span>}
        {stale&&<p role="alert">Workspace changed. Generate a new preview.</p>}
        {error&&<p role="alert" className="ws-error fresh-error">{error}</p>}
        {outputScopeOpen&&<section className="gow-scope-panel" aria-label="Design scope settings"><div className="gux-history-head"><strong>Design scope</strong><button className="btn" disabled={busy} onClick={()=>void inspectOutputScope()}>Inspect Scope</button><button className="btn" onClick={()=>setOutputScopeOpen(false)}>Close scope</button></div>
      <label>Include saved PageID <input type="number" min="1" value={includePage} disabled={busy} onChange={event=>setIncludePage(event.target.value)}/></label>
      <button className="btn" disabled={busy||!Number.isSafeInteger(Number(includePage))||Number(includePage)<=0||outputIntent.includePageIds.includes(Number(includePage))} onClick={()=>{setOutputIntent(old=>({...old,includePageIds:[...old.includePageIds,Number(includePage)]}));setOutputPlan(null);setPreview(null);}}>Include Design</button>
      {outputIntent.includePageIds.map(id=><button key={id} className="btn" disabled={busy} onClick={()=>{setOutputIntent(old=>({...old,includePageIds:old.includePageIds.filter(x=>x!==id)}));setOutputPlan(null);setPreview(null);}}>Remove {id}</button>)}
      {outputPlan && <><h4>Selected designs ({outputPlan.roots.length})</h4>{outputPlan.roots.length===0&&<p>No pending design scope.</p>}<ul>{outputPlan.roots.map(root=><li key={root.pageId}>{root.pageKey} · {root.pageId} — {root.reasons.join(', ')}</li>)}</ul><p>Observed database changes are not attributed to this workspace's user.</p><p>Retirement review: {outputPlan.retirementReviewPageIds.join(', ')||'None'} · Blocked: {outputPlan.blockedPageIds.join(', ')||'None'}</p>{outputPlan.retirementReviewPageIds.map(id=><label key={id}><input type="checkbox" disabled={busy} checked={outputIntent.retirePageIds?.includes(id)??false} onChange={e=>{setOutputIntent(old=>({...old,retirePageIds:e.target.checked?[...new Set([...(old.retirePageIds??[]),id])]:(old.retirePageIds??[]).filter(x=>x!==id)}));setPreview(null);setApprovedIds([]);transaction.current='';}}/> Retire design {id}</label>)}{outputPlan.retirementReviewPageIds.length>0&&<button className="btn" disabled={busy||!outputIntent.retirePageIds?.length} onClick={()=>void generateOutput({...outputIntent,selectedPageIds:[],includePageIds:outputIntent.includePageIds.filter(page=>!outputIntent.retirePageIds?.includes(page)),includeSql:false})}>Review selected retirements</button>}<details><summary>Saved design catalog</summary><ul>{outputPlan.catalog.map(entry=><li key={entry.pageId}>{entry.pageKey} · {entry.pageId} · {entry.status}: {entry.reason}</li>)}</ul></details></>}
        </section>}
        {preview&&!stale?<>
          <div className="pgw-filters"><label>View <select aria-label="Filter changes by design" value={focusPage??''} onChange={e=>{setFocusPage(e.target.value?Number(e.target.value):null);setSelected('');}}><option value="">All designs</option>{(preview.designs??outputPlan?.roots??[]).map(d=><option key={d.pageId} value={d.pageId}>{d.pageKey}</option>)}</select></label><span>{visible.length} visible / {preview.files.length} total · Filter only</span></div>
          <div className="fresh-summary"><strong>{preview.files.length} files</strong>{count('New')>0&&<span className="fresh-mark new">+ {count('New')} New</span>}{count('Modified')>0&&<span className="fresh-mark modified">M {count('Modified')} Modified</span>}{reviewStatus>0&&<span className="fresh-mark untracked">{reviewStatus} File conflicts</span>}{count('Merge')>0&&<span>{count('Merge')} Merge</span>}{count('Retire')>0&&<span className="fresh-mark removed">{count('Retire')} Retire</span>}{count('Unchanged')>0&&<span className="fresh-mark unchanged">{count('Unchanged')} Unchanged</span>}{count('PreserveDeveloperChange')>0&&<span>{count('PreserveDeveloperChange')} Preserved</span>}{blocking>0&&<strong className="gux-severity-blocking" role="alert">{incompleteDesigns?'Generation incomplete · ':''}{blocking} blocking issues</strong>}{warningCount>0&&<span className="gux-severity-warning">{warningCount} warnings</span>}</div>
          <ReviewDockWorkspace storageKey="crud-preview-docks-gux-v1" defaultBottomPinned={false} attentionPanel={blocking||reviewRequest?'issues':undefined} attentionRevision={reviewRequest} explorerLabel={`Changes (${visible.length})`} outputLabel={`Review Center${issues.length?` · ${issues.length} issues`:''}`} panels={[
            {id:'summary',label:'Summary',content:<ReviewSummary files={preview.files.length} selected={approvedIds.length} ready={outputReady} issues={issues} operation="Save Output"/>},
            {id:'issues',label:`Issues${issues.length?` (${issues.length})`:''}`,content:<ReviewIssues issues={issues} onNavigate={navigateIssue} canNavigate={path=>preview.files.some(f=>f.relativePath===path)}/>},
            {id:'details',label:'Details',content:<ReviewDetails groups={outputDetails}/>},
          ]} explorer={<FileExplorer key={explorerRevision} files={visible} selected={outputFile?.relativePath??''} onSelect={selectFile} initiallyExpanded compact showUnchanged={showUnchanged} onShowUnchanged={setShowUnchanged} approval={approval&&preview.canExport?{checked:new Set(approval.changes.filter(c=>approvedIds.includes(c.changeId)).map(c=>c.relativePath)),disabled:busy,onToggle:(path,checked)=>{const c=approval.changes.find(c=>c.relativePath===path);if(c)selectId(c.changeId,checked)}}:undefined}/>}>
            <section className="fresh-inspector" aria-label="File preview">{outputFile?<>
              <div className="fresh-file-head gux-file-head"><strong title={outputFile.relativePath}>{outputFile.relativePath.split('/').pop()}</strong><span className={`fresh-mark ${outputFile.status.toLowerCase()}`}>{outputFile.status}</span><details className="gux-menu gux-align-right"><summary title="File actions" aria-label="File actions">⋯</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.closest('details')?.removeAttribute('open')}}><code>{outputFile.relativePath}</code><small>{outputFile.templateId} · Ownership: {outputFile.ownership??'Unknown'}</small><button className="btn" onClick={()=>copySource(outputFile.generatedContent)}>Copy Source</button><button className="btn" onClick={()=>copySource(outputFile.relativePath)}>Copy Relative Path</button><button className="btn" disabled={busy||!!stale||!outputChange} onClick={()=>void openOutput('FilePath')}>Copy Full Path</button>{outputActions.openContainingFolder&&<button className="btn" disabled={busy||!!stale||!outputChange||outputFile.originalContent===null} onClick={()=>void openOutput('OpenContainingFolder')}>Open Containing Folder</button>}<button className="btn" disabled={busy||!preview.canExport||!outputChange||outputChange.operation==='Retire'} onClick={()=>void outputDownload('file')}>Download File</button></div></details></div>
              <div className="fresh-tabs gux-source-toolbar" aria-label="Source view">{(outputFile.originalContent===null?(['generated'] as const):(['compare','original','generated'] as const)).map(tab=><button key={tab} className={`btn ${actualView===tab?'primary':''}`} aria-pressed={actualView===tab} onClick={()=>setView(tab)}>{tab==='original'?'Current output':tab==='compare'?'Differences':'Generated'}</button>)}<span className="gux-spacer"/>{outputChange&&<><label className="gux-include"><input type="checkbox" disabled={busy||!preview.canExport} checked={approvedIds.includes(outputChange.changeId)} onChange={e=>selectId(outputChange.changeId,e.target.checked)}/> Include in output</label><button className="btn" aria-expanded={reviewOpen} onClick={()=>setReviewOpen(v=>!v)}>{requiresExplicit(outputChange.status)?'Review':'Properties'} <Icon name="chevronDown"/></button></>}</div>
              {reviewOpen&&<div className="fresh-approval gux-file-review">
              {outputChange&&(requiresExplicit(outputChange.status)||outputChange.operation==='Retire')&&<label>Resolution <select disabled={busy} value={choices[outputChange.changeId]??'Automatic'} onChange={e=>{if(e.target.value==='UseMerged'){void acceptOutputMerge(outputFile?.mergedContent??outputChange.mergedContent??null);}else if(e.target.value==='AcceptGenerated'&&outputChange.status==='Merge'){void acceptOutputMerge(null,true);}else{setChoices(old=>({...old,[outputChange.changeId]:e.target.value as WorkspaceResolution['choice']}));transaction.current='';}}}><option value="Automatic">Review required</option><option value="AcceptGenerated">{outputChange.operation==='Retire'?'Explicitly retire owned artifact':'Explicitly replace with generated source'}</option>{outputChange.status==='Merge'&&!outputHasRename&&<option value="UseMerged">Use reviewed merged source</option>}</select></label>}
              {!outputHasRename&&outputChange&&['Conflict','Merge','Untracked'].includes(outputChange.status)&&/^(R|B|SG)\d/.test(outputFile.templateId)&&<button className="btn" disabled={busy||!!stale||!preview.canPublish} onClick={()=>setMergeText(outputFile.mergedContent??outputFile.generatedContent)}>Review manual merge</button>}
              {mergeText!==null&&<><textarea rows={8} aria-label="Reviewed output merged source" value={mergeText} onChange={e=>setMergeText(e.target.value)}/><button className="btn" disabled={busy||!!stale} onClick={()=>void acceptOutputMerge()}>Validate output merge</button><button className="btn" disabled={busy} onClick={()=>setMergeText(null)}>Cancel merge edit</button></>}
              {outputFile.baselineContent!=null&&<details><summary>Previous generated ancestor</summary><pre>{outputFile.baselineContent}</pre></details>}
              </div>}
              {outputFile.templateId==='SQL01'&&<p className="fresh-source-notice">Optional review-only SQL. Never executed by Generate or Save Output.</p>}
              {actualView==='compare'?<FileComparer compact original={outputFile.originalContent} generated={shownFile?.generatedContent??outputFile.generatedContent}/>:<SourceViewer compact content={actualView==='original'?outputFile.originalContent:shownFile?.generatedContent??outputFile.generatedContent}/>}
            </>:<div className="generation-ready"><strong>{preview.files.length?'Select a file to preview.':'No files generated.'}</strong><span>{issues.length?'Review Issues for the affected designs.':'No pending output changes in this scope.'}</span></div>}</section>
          </ReviewDockWorkspace>
        </>:<div className="fresh-placeholder generation-ready"><Icon name="file"/><strong>{busy?'Working…':'Ready to generate'}</strong><span>{busy?'Waiting for the current operation.':'Generate committed designs, then review the files and any actionable issues.'}</span></div>}
      {historyOpen&&<section className="gux-history"><div className="gux-history-head"><strong>Output transaction history</strong><button className="btn" onClick={()=>{setHistoryOpen(false);setRollback(null)}}>Close history</button></div>{rollbackWorkspace===active.workspaceId&&history.length?history.map(h=><div key={h.transactionId}>{h.transactionId} · {h.state} · {h.startedUtc} {h.state==='Committed'&&<button className="btn" disabled={busy} onClick={()=>void previewRollback(h.transactionId)}>Review output rollback</button>}</div>):<p>No matching transaction history.</p>}{rollback&&rollbackWorkspace===active.workspaceId&&<><ul>{rollback.paths.map(path=><li key={path}>{path}{rollback.conflicts.includes(path)?' — Conflict':''}</li>)}</ul><button className="btn" disabled={busy||rollback.conflicts.length>0} onClick={()=>void restore()}>Restore complete operation</button><p>Rollback restores output and ownership, not SQL metadata.</p></>}</section>}
      </div>
      <div className="fresh-footer"><span role="status">{outputStatus}</span>
        {approval&&<details className="gux-menu gux-align-right gux-menu-up"><summary>Selection ▾</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.closest('details')?.removeAttribute('open')}}><button className="btn" disabled={busy||!preview?.canExport} onClick={()=>{setApprovedIds(selectEligibleProjectChanges(approval));transaction.current=''}}>Select output changes</button><button className="btn" disabled={busy||!preview?.canExport} onClick={()=>{setApprovedIds(approval.changes.filter(c=>actionable(c.status)).map(c=>c.changeId));transaction.current=''}}>Select all incl. SQL</button><button className="btn" disabled={busy} onClick={()=>{setApprovedIds([]);transaction.current=''}}>Clear selection</button><button className="btn" disabled={busy||!approvedIds.length} onClick={reviewOutputSelection}>Review module selection</button><button className="btn" disabled={busy||!approval.changes.some(c=>approvedIds.includes(c.changeId)&&c.operation==='Retire')} onClick={()=>{const retiring=approval.changes.filter(c=>approvedIds.includes(c.changeId)&&c.operation==='Retire');if(window.confirm(`Explicitly retire ${retiring.length} reviewed owned files? Modified or unknown files remain protected.`)){setChoices(old=>({...old,...Object.fromEntries(retiring.map(c=>[c.changeId,'AcceptGenerated' as const]))}));transaction.current='';}}}>Approve selected retirements</button><small>Required groups are selected together. Review module selection before saving a subset. SQL review files are optional.</small></div></details>}
        {preview&&!stale&&<button className="btn" disabled={busy} onClick={()=>setReviewRequest(n=>n+1)}>Review Changes</button>}
        <details className="gux-menu gux-align-right gux-menu-up"><summary>Download ▾</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.closest('details')?.removeAttribute('open')}}><button className="btn" disabled={busy||!!stale||!preview?.canExport||!outputChange||outputChange.operation==='Retire'} onClick={()=>void outputDownload('file')}>Download File</button><button className="btn" disabled={busy||!!stale||!preview?.canExport||!approvedIds.length} onClick={()=>void outputDownload('selected')}>Selected ZIP</button><button className="btn" disabled={busy||!!stale||!preview?.canExport} onClick={()=>void outputDownload('all')}>Complete ZIP</button></div></details>
        <button className="btn primary" disabled={!outputReady} onClick={()=>void publishOutput()}>Save Output ({approvedIds.length})</button><button className="btn" disabled={busy} onClick={onClose}>Close</button>
      </div>
    </div>
  </Modal>;
  return <Modal wide className="generation-workspace gux-workspace" maximized={maximized} labelId="fresh-preview-title" onClose={() => { if (!busy) onClose(); }}>
    <div className="modal-head generation-titlebar"><h3 id="fresh-preview-title">Project Changes</h3><div className="generation-window-actions"><button type="button" className="icon-btn" aria-label={maximized ? 'Restore window' : 'Maximize window'} title={maximized ? 'Restore window' : 'Maximize window'} onClick={() => setMaximized(value => !value)}><Icon name={maximized ? 'collapse' : 'fit'}/></button><button type="button" className="icon-btn" disabled={busy} onClick={onClose} aria-label="Close" title="Close"><Icon name="x"/></button></div></div>
    <div className="fresh-preview">
      <div className="fresh-toolbar gux-main-toolbar"><div className="gux-target" title={active?.rootPath}><Icon name="folder"/><strong>{active?.name ?? 'No active project'}</strong><code>{active?.rootPath ?? 'Configure a project first.'}</code></div><button type="button" className="btn primary" data-initial-focus disabled={busy || active?.mode !== 'Existing'} onClick={() => void generate()}>{busy ? 'Working…' : 'Generate / Refresh'}</button><span role="status" className="gux-operation-status">{busy?'Operation in progress':preview?'Preview ready':'Committed project metadata'}</span><details className="gux-menu gux-align-right"><summary aria-label="Project actions" title="Project actions">⋯</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest("button")) e.currentTarget.closest("details")?.removeAttribute("open")}}><strong>Project information</strong><code>{active?.rootPath}</code><small>AR03 · Standard CRUD · metadata SQL preview</small><button className="btn" disabled={!approval||!!stale||busy} onClick={()=>void download()}>Download ZIP</button><button className="btn" disabled={busy||!active} onClick={()=>void refreshHistory()}>History</button><button className="btn" disabled={busy||!active} onClick={()=>void recover()}>Recover</button></div></details>{(error||active?.readiness==='RecoveryRequired')&&<button className="btn" disabled={busy||!active} onClick={()=>void recover()}>Recover</button>}</div>
      <div className="generation-content">
      {error && <p role="alert" className="ws-error fresh-error">{error}</p>}
      {stale && <p role="alert">Workspace changed. Generate a new preview.</p>}
      {receipt && <div role="status">{receipt.state}: Created {receipt.created}, updated {receipt.updated}. {receipt.buildStatus}<details><summary>Transaction details</summary>{receipt.transactionId}</details></div>}
      {preview && !stale ? <>
        <div className="pgw-filters"><label>View <select aria-label="Filter changes by design" value={focusPage??''} onChange={e=>{setFocusPage(e.target.value?Number(e.target.value):null);setSelected('');}}><option value="">All designs</option>{(preview.designs??[]).map(d=><option key={d.pageId} value={d.pageId}>{d.pageKey} ({d.status})</option>)}</select></label><span>{visible.length} visible / {preview.files.length} total · Filter only</span></div>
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
      </> : <div className="fresh-placeholder generation-ready"><Icon name="file"/><strong>{busy?'Working…':'Ready to generate'}</strong><span>{busy?'Waiting for the current operation.':'Generate all committed designs in the configured metadata scope. Preview does not modify the target project.'}</span></div>}
      {historyOpen&&active&&<section className="gux-history"><div className="gux-history-head"><strong>Transaction history</strong><button className="btn" onClick={()=>{setHistoryOpen(false);setRollback(null)}}>Close history</button></div>{rollbackWorkspace===active.workspaceId&&history.length>0?history.map(h=><div key={h.transactionId}>{h.transactionId} · {h.state} · {h.startedUtc} {h.state==='Committed'&&h.scope!=='BootstrapRollback'&&<button type="button" className="btn" disabled={busy} onClick={()=>void previewRollback(h.transactionId)}>Review complete rollback</button>}</div>):<p>{busy?'Loading…':'No matching transaction history.'}</p>}{rollback&&active.workspaceId===rollbackWorkspace&&<div><h4>Complete rollback preview</h4><ul>{rollback.paths.map(path=><li key={path}>{path}{rollback.conflicts.includes(path)?' — Conflict':''}</li>)}</ul><button type="button" className="btn" disabled={busy||rollback.conflicts.length>0} onClick={()=>void restore()}>Restore complete operation</button><p>Rollback restores files and ownership only, not the database.</p></div>}</section>}
      </div>
      <div className="fresh-footer"><span role="status">{stale?'Refresh required':busy?'Working…':ready?`${approvedIds.length} selected — ready to apply`:blocking?'Apply blocked — see Issues':approvedIds.length?`${approvedIds.length} selected — review required`:preview?'Select changes to Apply':'Ready'}</span>{approval&&<details className="gux-menu gux-align-right gux-menu-up"><summary>Selection ▾</summary><div className="gux-menu-content" onClick={e=>{if((e.target as Element).closest("button")) e.currentTarget.closest("details")?.removeAttribute("open")}}><button className="btn" disabled={busy||!!stale} onClick={()=>{setApprovedIds(selectEligibleProjectChanges(approval));transaction.current="";}}>Select all eligible project changes</button><button className="btn" disabled={busy} onClick={()=>{setApprovedIds([]);transaction.current="";}}>Clear selection</button><small>Required groups are selected together. SQL01 optional; adoption requires review.</small></div></details>}{preview&&!stale&&<button className="btn" disabled={busy} onClick={()=>setReviewRequest(n=>n+1)}>Review Changes</button>}<button type="button" className="btn primary" disabled={!ready} onClick={()=>void apply()}>Apply Selected ({approvedIds.length})</button><button type="button" className="btn" disabled={busy} onClick={onClose}>Close</button></div>
    </div>
  </Modal>;
}
