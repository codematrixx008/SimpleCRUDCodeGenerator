import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';
import { generateProject, readProjectScope } from '../../api/generationApi';
import { getApiFailure } from '../../util/httpClient';
import type { ProjectScopeSummary } from '../../models/generation/GenerationResult';
import { useGeneratedOutput } from '../../hooks/useGeneratedOutput';
import GeneratedFileExplorer from './GeneratedFileExplorer';
import GeneratedSourceTabs from './GeneratedSourceTabs';
import GeneratedSourceViewer from './GeneratedSourceViewer';
import GenerationStatusBar from './GenerationStatusBar';
import './generatedOutput.css';

export default function GenerateProjectDialog({ onClose, validate }: {
  onClose: () => void;
  validate: () => void;
}) {
  const running = useRef(false);
  const split = useRef<HTMLDivElement>(null);
  const [leftWidth, setLeftWidth] = useState(32);
  const [maximized, setMaximized] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const output = useGeneratedOutput(0);
  const [scope, setScope] = useState<ProjectScopeSummary | null>(null);
  const [scopeError, setScopeError] = useState('');
  useEffect(() => {
    const abort = new AbortController();
    void readProjectScope(abort.signal).then(value => { if (!abort.signal.aborted) setScope(value); })
      .catch(failure => { if (!abort.signal.aborted) setScopeError(getApiFailure(failure).message); });
    return () => abort.abort();
  }, []);
  const blocked = scope?.designs.filter(d => d.status === 'Blocked') ?? [];
  const close = () => { if (!running.current) onClose(); };
  const generate = async () => {
    if (running.current || output.latestLoading || !scope || blocked.length || !scope.designs.some(d => d.status === "Candidate")) return;
    setError(''); running.current = true; setBusy(true);
    try {
      validate();
      output.acceptGeneration(await generateProject(scope.revision));
    } catch (failure) { setError(getApiFailure(failure).message); }
    finally { running.current = false; setBusy(false); }
  };
  const adjust = (value: number) => setLeftWidth(Math.min(65, Math.max(20, value)));
  return <Modal labelId="generate-project-title" wide className="generated-output-dialog" maximized={maximized} onClose={close}>
    <div className="modal-head"><h3 id="generate-project-title">Generate Project</h3><span className="grow"/>
      <button className="icon-mini" type="button" aria-label={maximized ? 'Restore window' : 'Maximize window'} title={maximized ? 'Restore' : 'Maximize'} onClick={() => setMaximized(v => !v)}>{maximized ? '❐' : '□'}</button>
      <button className="icon-mini" type="button" aria-label="Close" disabled={busy} onClick={close}>✕</button></div>
    <div className="output-summary"><div><span>Pages / CRUD Modules</span><strong>{scope ? `${scope.pages} / ${scope.modules}` : "—"}</strong></div><div><span>Components / Popups</span><strong>{scope ? `${scope.components} / ${scope.popups}` : "—"}</strong></div><div><span>Metadata</span><strong>All saved designs</strong></div><div><span>Output Directory</span><code title={output.run?.outputDirectory}>{output.run ? `Server/${output.run.outputDirectory}` : 'Server/GeneratedOutput/'}</code></div></div>
    <GenerationStatusBar busy={busy} loading={output.latestLoading} run={output.run} revision={scope?.revision ?? ""} error={error}/>
    {scopeError && <div className="output-banner" role="alert">Could not load project scope: {scopeError}</div>}
    {scope && <details className="output-review" open={blocked.length > 0 || undefined}><summary>{scope.designs.length} saved designs · {blocked.length} blocked</summary><ul>{scope.designs.map(d => <li key={d.pageId}>{d.pageKey} — {d.rootKind ?? 'Unknown'} · {d.status}{d.status !== 'Candidate' ? `: ${d.reason}` : ''}</li>)}</ul></details>}
    {output.latestError && <div className="output-banner" role="alert">Could not load previous output: {output.latestError}</div>}
    {output.treeError && <div className="output-banner" role="alert">Could not load file tree: {output.treeError}</div>}
    {output.run && output.run.reviewNotes.length > 0 && <details className="output-review"><summary>{output.run.reviewNotes.length} review note(s) · native acceptance pending</summary><ul>{output.run.reviewNotes.map((note,i) => <li key={i}>{note}</li>)}</ul></details>}
    <div className="output-split" ref={split} aria-busy={busy || output.treeLoading}>
      <div className="output-left" style={{flexBasis: `${leftWidth}%`}}><GeneratedFileExplorer key={output.run?.runId ?? 'empty'} nodes={output.nodes} runId={output.run?.runId ?? ''} selected={output.tabs.active} onSelect={output.open} refresh={output.refresh} busy={busy || output.latestLoading || output.treeLoading}/></div>
      <div className="output-divider" role="separator" aria-label="Resize file explorer" aria-orientation="vertical" tabIndex={0} aria-valuemin={20} aria-valuemax={65} aria-valuenow={Math.round(leftWidth)}
        onPointerDown={e => {e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);}}
        onPointerMove={e => {if (e.currentTarget.hasPointerCapture(e.pointerId) && split.current) {const rect = split.current.getBoundingClientRect(); adjust((e.clientX-rect.left)/rect.width*100);}}}
        onKeyDown={e => {if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {e.preventDefault(); adjust(leftWidth + (e.key === 'ArrowLeft' ? -3 : 3));}}}/>
      <section className="output-right" aria-label="Generated source viewer">
        <GeneratedSourceTabs tabs={output.tabs} onSelect={output.open} onClose={output.close}/>
        {output.fileError ? <div className="output-placeholder" role="alert">{output.fileError} <button className="btn" onClick={output.retryFile}>Retry file</button></div> : output.content ? <GeneratedSourceViewer key={`${output.run?.runId}:${output.content.relativePath}`} file={output.content}/> : <div className="output-placeholder">{output.fileLoading ? 'Loading source…' : output.run ? 'Select a generated file from the explorer.' : 'Click Generate to write and preview source files.'}</div>}
      </section>
    </div>
    <div className="modal-foot"><span className="muted">Read-only preview · no target project changes</span><span className="grow"/><button className="btn primary" disabled={busy || output.latestLoading || !scope || blocked.length > 0 || !scope.designs.some(d => d.status === "Candidate")} onClick={() => void generate()}>{busy ? 'Generating…' : 'Generate'}</button></div>
  </Modal>;
}
