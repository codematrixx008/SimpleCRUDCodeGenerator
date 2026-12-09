import { useEffect, useMemo, useRef, useState } from 'react';
import { bootstrapApi } from '../api/bootstrapApi';
import { workspaceApi } from '../api/workspaceApi';
import type { BootstrapFile, BootstrapFileContent, BootstrapPlan, BootstrapStatus } from '../models/generation/Bootstrap';
import { BASE_PROJECT_CONTRACT } from '../models/generation/Workspace';
import { getApiFailure } from '../util/httpClient';
import { downloadBlob } from '../lib/download';
import { useWorkspaceSession } from './WorkspaceSession';
import WorkspaceShell from './WorkspaceShell';
import LegacyWorkspaceBootstrapPage from './LegacyWorkspaceBootstrapPage';
import FileExplorer from '../components/fileReview/FileExplorer';
import FileReviewWorkspace from '../components/fileReview/FileReviewWorkspace';
import SourceViewer from '../components/fileReview/SourceViewer';
import Modal from '../components/ui/Modal';
import './bootstrap.css';
import '../components/generation/freshModelPreview.css';

const terminal = (status: BootstrapStatus | null) => status?.state === 'RolledBack';
function BootstrapFileReview({ plan, onClose }: { plan: BootstrapPlan; onClose: () => void }) {
  const [files, setFiles] = useState<BootstrapFile[]>([]);
  const [selected, setSelected] = useState<string>('');
  const [content, setContent] = useState<BootstrapFileContent | null>(null);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const treeFiles = useMemo(() => files.map(f => ({...f,status:'New'})), [files]);
  const file = files.find(f => f.relativePath === selected);
  useEffect(() => {
    const controller = new AbortController();
    bootstrapApi.files(plan, controller.signal).then(result => { if (!controller.signal.aborted) setFiles(result); })
      .catch(e => { if (!controller.signal.aborted) setError(getApiFailure(e).message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [plan]);
  useEffect(() => {
    setContent(null); setFileError('');
    if (!file) return;
    const controller = new AbortController();
    bootstrapApi.content(plan, file.fileId, controller.signal).then(result => { if (!controller.signal.aborted) setContent(result); })
      .catch(e => { if (!controller.signal.aborted) setFileError(getApiFailure(e).message); });
    return () => controller.abort();
  }, [file, plan]);
  const runDownload = async (task: () => Promise<Blob>, name: string) => {
    setBusy(true); setError('');
    try { downloadBlob(name, await task()); } catch(e) { setError(getApiFailure(e).message); } finally { setBusy(false); }
  };
  return <Modal wide labelId="bootstrap-review-title" onClose={onClose}>
    <div className="modal-head"><h3 id="bootstrap-review-title">AR03 BaseProject — File Review</h3><button type="button" className="btn" onClick={onClose}>Close</button></div>
    <div className="fresh-preview bootstrap-review"><div className="fresh-toolbar"><strong>{plan.fileCount.toLocaleString()} source files</strong><span className="fresh-mark new">All New</span><span className="grow"/><button type="button" className="btn" disabled={busy} onClick={() => void runDownload(() => bootstrapApi.download(plan),'SmartOffice-AR03-BaseProject.zip')}>Download ZIP</button></div>
      {loading && <p role="status">Loading file inventory…</p>}{error && <p role="alert" className="ws-error">{error}</p>}
      <FileReviewWorkspace explorer={<FileExplorer files={treeFiles} selected={selected} onSelect={setSelected}/>}><section className="fresh-inspector" aria-label="BaseProject source">
        {!file ? <p className="fresh-placeholder">Select a file to view its verified source.</p> : <><div className="fresh-file-head"><strong>{file.relativePath}</strong><span>{file.sizeBytes.toLocaleString()} bytes · {file.contentKind}</span><button type="button" className="btn" disabled={busy} onClick={() => void runDownload(() => bootstrapApi.downloadFile(plan,file.fileId),file.relativePath.split('/').pop() ?? 'source')}>Download file</button></div>
        {fileError ? <p role="alert">{fileError}</p> : content?.file.fileId !== file.fileId ? <p role="status">Loading verified source…</p> : content.file.contentKind === 'Binary' ? <div className="fresh-source-notice">Binary file · SHA-256 <code className="bootstrap-hash">{file.sha256}</code></div> : <SourceViewer key={file.fileId} content={content.content}/>}</>}
      </section></FileReviewWorkspace>
    </div>
  </Modal>;
}

function CurrentBootstrap({ id, name, root }: { id: string; name: string; root: string }) {
  const { configure, refresh } = useWorkspaceSession();
  const [plan, setPlan] = useState<BootstrapPlan | null>(null);
  const [status, setStatus] = useState<BootstrapStatus | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [review, setReview] = useState(false);
  const [retry, setRetry] = useState(0);
  const request = useRef('');
  const action = useRef(false);
  const refreshRef = useRef(refresh); refreshRef.current = refresh;
  const operation = status?.operationId;
  const running = status?.running;
  const state = status?.state;
  useEffect(() => {
    const controller = new AbortController();
    setReady(false); setError(''); setBusy(true); setPlan(null);
    const connect = async () => {
      try {
        const result = await bootstrapApi.active(id, controller.signal);
        if (controller.signal.aborted) return;
        setStatus(result); setReady(true);
        if (!result || terminal(result)) {
          const prepared = await bootstrapApi.prepare(id, controller.signal);
          if (!controller.signal.aborted) setPlan(prepared);
        }
      } catch(e) { if (!controller.signal.aborted) setError(getApiFailure(e).message); }
      finally { if (!controller.signal.aborted) setBusy(false); }
    };
    void connect();
    return () => controller.abort();
  }, [id, retry]);
  useEffect(() => {
    if (!operation || !running) return;
    const controller = new AbortController();
    let timer: number | undefined;
    const poll = async () => {
      try { const next = await bootstrapApi.status(id, operation, controller.signal); if (!controller.signal.aborted) { setStatus(next); setError(''); } }
      catch(e) { if (!controller.signal.aborted) setError(`Status connection interrupted: ${getApiFailure(e).message}`); }
      if (!controller.signal.aborted) timer = window.setTimeout(poll,1000);
    };
    timer = window.setTimeout(poll,750);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [id, operation, running]);
  useEffect(() => {
    if (state !== 'Committed' || running) return;
    let alive = true;
    refreshRef.current().catch(e => { if (alive) setError(`Initialization committed. Refresh workspace: ${getApiFailure(e).message}`); });
    return () => { alive = false; };
  }, [state, running]);
  const run = async (task: () => Promise<void>) => {
    if (action.current) return;
    action.current = true; setBusy(true); setError('');
    try { await task(); } catch(e) { setError(getApiFailure(e).message); }
    finally { action.current = false; setBusy(false); }
  };
  const start = () => void run(async () => {
    if (!plan || Date.parse(plan.expiresUtc) <= Date.now()) { setError('Review expired. Refresh plan before initializing.'); return; }
    request.current ||= crypto.randomUUID().replace(/-/g,'');
    try { setStatus(await bootstrapApi.start(plan, request.current)); setPlan(null); }
    catch(e) {
      // Unknown HTTP outcome: reconnect before allowing another reviewed start.
      setPlan(null); setReady(false);
      try { const next = await bootstrapApi.active(id); setStatus(next); setReady(true); } catch { /* manual reconnect required */ }
      throw e;
    }
  });
  const pending = !!status && !terminal(status);
  const percent = status && status.totalFiles > 0 ? Math.min(100, status.completedFiles / status.totalFiles * 100) : 0;
  return <WorkspaceShell setup="initialize" projectName={name} configure={configure} locked={busy || !!running}>
    <main className="ws-content bootstrap-page"><div className="ws-page-head"><h1>Initialize Project</h1><span className="bootstrap-version">AR03 BaseProject</span></div>
      <section className="bootstrap-panel"><h2>Project configuration</h2><dl><dt>Project</dt><dd>{name}</dd><dt>Target directory</dt><dd><code>{root}</code></dd><dt>Source</dt><dd>{plan?.sourceRoot ? <code>{plan.sourceRoot}</code> : "External AR03 source (Workspaces:BootstrapSourceRoot)"}</dd></dl></section>
      {error && <p role="alert" className="ws-error">{error}</p>}
      {!pending && <><section className="bootstrap-panel"><h2>Initialization plan</h2>{plan ? <><div className="bootstrap-metrics"><div><strong>{plan.fileCount.toLocaleString()}</strong><span>Source files</span></div><div><strong>{(plan.totalBytes / 1000000).toFixed(2)} MB</strong><span>Source size</span></div></div><p>✓ Trusted source and destination validated</p><small>Plan expires {new Date(plan.expiresUtc).toLocaleTimeString()}.</small><p>{plan.targetExists ? 'Existing empty directory — preserve root identity and permissions.' : 'New directory — publish verified copy.'}</p><p>Complete project copy. No SQL execution, build or module generation.</p><div className="bootstrap-actions"><button className="btn" type="button" disabled={busy} onClick={() => setReview(true)}>View Files</button><button className="btn" type="button" disabled={busy} onClick={() => void run(async () => downloadBlob('SmartOffice-AR03-BaseProject.zip', await bootstrapApi.download(plan)))}>Download ZIP</button></div></> : <p role="status">{busy ? 'Verifying external bootstrap source…' : ready ? 'Initialization plan not available.' : 'Connecting to workspace…'}</p>}</section>
      <footer className="bootstrap-actions"><button className="btn" type="button" disabled={busy} onClick={() => { request.current=''; setPlan(null); setRetry(v => v+1); }}>Refresh plan</button><span className="grow"/><button className="btn primary" type="button" disabled={!ready || !plan || busy || Date.parse(plan.expiresUtc) <= Date.now()} onClick={start}>Initialize Project</button></footer></>}
      {pending && status && <section className="bootstrap-panel"><h2>{status.running ? 'Initializing Project' : status.state === 'Committed' ? 'Initialization complete' : 'Initialization recovery'}</h2><p role="status">{status.state}{status.running ? ' · Running' : ''}</p>
        <progress aria-label="Completed file copies" max={100} value={status.progressKnown ? percent : undefined}/><p>{status.progressKnown ? `${status.completedFiles.toLocaleString()} / ${status.totalFiles.toLocaleString()} files (including workspace state)` : 'Last progress unavailable; recovery will inspect the files.'}</p>
        <p>{(status.elapsedMs/1000).toFixed(1)} s elapsed {status.copyMs != null && `· Copy ${(status.copyMs/1000).toFixed(2)} s`} {status.verifyMs != null && `· Verify ${(status.verifyMs/1000).toFixed(2)} s`}</p>{status.error && <p role="alert" className="ws-error">{status.error}</p>}
        <div className="bootstrap-actions">{status.running ? <button className="btn" disabled={!status.canCancel || busy} onClick={() => void run(async () => setStatus(await bootstrapApi.cancel(id,status.operationId)))}>Cancel</button> : status.state === 'Committed' ? <button className="btn primary" disabled={busy} onClick={() => void run(refresh)}>Open Workspace</button> : <button className="btn primary" disabled={busy} onClick={() => void run(async () => { if (status.state === 'RollingBack') { await workspaceApi.recover(id); request.current = ''; setRetry(v => v+1); } else setStatus(await bootstrapApi.recover(id)); })}>Recover</button>}
        <button className="btn" disabled={busy || !!running} onClick={() => void run(async () => { const next = await bootstrapApi.active(id); setStatus(next); if (!next || terminal(next)) { request.current = ''; setRetry(v => v+1); } })}>Refresh status</button></div>
      </section>}
      {review && plan && <BootstrapFileReview plan={plan} onClose={() => setReview(false)}/>}
    </main></WorkspaceShell>;
}
export default function WorkspaceBootstrapPage() {
  const { active, configure } = useWorkspaceSession();
  if (!active) return null;
  return active.targetContract === BASE_PROJECT_CONTRACT ? <CurrentBootstrap key={active.workspaceId + ':' + active.revision} id={active.workspaceId} name={active.name} root={active.rootPath}/> : <WorkspaceShell setup="initialize" projectName={active.name} configure={configure}><LegacyWorkspaceBootstrapPage/></WorkspaceShell>;
}
