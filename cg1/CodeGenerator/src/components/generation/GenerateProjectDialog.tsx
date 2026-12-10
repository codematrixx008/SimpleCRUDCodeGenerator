import { useEffect, useRef, useState } from 'react';
import Modal from '../ui/Modal';
import { Icon } from '../ui/icons';
import ReviewDockWorkspace from '../layout/ReviewDockWorkspace';
import { generateProject, readProjectScope } from '../../api/generationApi';
import { getApiFailure } from '../../util/httpClient';
import type { ProjectScopeSummary } from '../../models/generation/GenerationResult';
import { useGeneratedOutput } from '../../hooks/useGeneratedOutput';
import GeneratedFileExplorer from './GeneratedFileExplorer';
import GeneratedSourceTabs from './GeneratedSourceTabs';
import GeneratedSourceViewer from './GeneratedSourceViewer';
import GenerationStatusBar from './GenerationStatusBar';
import GenerationBusyOverlay from './GenerationBusyOverlay';
import './generatedOutput.css';

export default function GenerateProjectDialog({ onClose, validate }: {
  onClose: () => void;
  validate: () => void;
}) {
  const running = useRef(false);
  const work = useRef<HTMLDivElement>(null);
  const generateButton = useRef<HTMLButtonElement>(null);
  const [maximized, setMaximized] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attention, setAttention] = useState({panel: '', revision: 0});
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
  const notes = output.run?.reviewNotes ?? [];
  const errors = [
    scopeError && `Could not load project scope: ${scopeError}`,
    error && `Generation failed: ${error}`,
    output.latestError && `Could not load previous output: ${output.latestError}`,
    output.treeError && `Could not load file tree: ${output.treeError}`,
    output.fileError && `Could not load source file: ${output.fileError}`,
  ].filter(Boolean);
  const issueCount = errors.length + blocked.length + notes.length;
  const hasError = errors.length > 0 || blocked.length > 0;
  const reveal = (panel: string) => { setFocusMode(false); setAttention(old => ({panel, revision: old.revision + 1})); };
  const errorKey = JSON.stringify([scopeError, error, output.latestError, output.treeError, output.fileError, blocked.map(d => [d.pageId, d.reason])]);
  useEffect(() => { if (hasError) { setFocusMode(false); setAttention(old => ({panel: 'issues', revision: old.revision + 1})); } }, [errorKey, hasError]);
  useEffect(() => { if (work.current) work.current.inert = busy; }, [busy]);
  const close = () => { if (!running.current) onClose(); };
  const generate = async () => {
    if (running.current || output.latestLoading || !scope || blocked.length || !scope.designs.some(d => d.status === "Candidate")) return;
    setError(''); running.current = true; setBusy(true);
    try {
      validate();
      output.acceptGeneration(await generateProject(scope.revision));
    } catch (failure) { setError(getApiFailure(failure).message); }
    finally { running.current = false; setBusy(false); window.requestAnimationFrame(() => { if (!generateButton.current?.disabled) generateButton.current?.focus({preventScroll:true}); }); }
  };
  const disabled = busy || output.latestLoading || !scope || blocked.length > 0 || !scope.designs.some(d => d.status === "Candidate");
  const loading = output.latestLoading || output.treeLoading || output.fileLoading;
  const panels = [
    {id:'output', label:'Output', content:<div className="output-log">
      {busy ? <p>Generation request in progress…</p> : error ? <p className="output-status-error" role="alert">{error}</p> : output.run ? <p>Published {output.run.generatedFileCount} source files. Native acceptance pending.</p> : <p>No successful generation selected.</p>}
      {loading && <p>Loading generated output…</p>}
      {output.run && <p>Output directory: <code>Server/{output.run.outputDirectory}</code></p>}
      {error && output.run && <p className="muted">Previous successful output remains selected.</p>}
    </div>},
    {id:'issues', label:`Issues (${issueCount})`, content:<div className="output-issues">
      <div className="output-issue-summary"><strong>{blocked.length} blocked designs</strong><span>{errors.length} request / preview errors</span><span>{notes.length} review notes</span></div>
      {issueCount ? <table className="output-issue-table"><thead><tr><th>Type</th><th>Description</th></tr></thead><tbody>
        {errors.map((message,i) => <tr key={`error-${i}`}><td className="output-status-error">Error</td><td>{message}</td></tr>)}
        {blocked.map(d => <tr key={d.pageId}><td className="output-status-error">Blocked</td><td>{d.pageKey}: {d.reason}</td></tr>)}
        {notes.map((note,i) => <tr key={`note-${i}`}><td className="output-review-note">Review</td><td>{note}</td></tr>)}
      </tbody></table> : <p className="muted">No issues reported.</p>}
    </div>},
    {id:'details', label:'Details', content:<div className="output-details">
      <dl><dt>Pages / CRUD Modules</dt><dd>{scope ? `${scope.pages} / ${scope.modules}` : '—'}</dd><dt>Components / Popups</dt><dd>{scope ? `${scope.components} / ${scope.popups}` : '—'}</dd><dt>Metadata</dt><dd>All saved designs</dd><dt>Output Directory</dt><dd><code>{output.run ? `Server/${output.run.outputDirectory}` : 'Server/GeneratedOutput/'}</code></dd>
      {output.run && <><dt>Artifacts</dt><dd>{output.run.generatedFileCount} files · {output.run.artifacts.filter(a => a.relativePath.endsWith('.cs')).length} C# · {output.run.artifacts.filter(a => /\.tsx?$/.test(a.relativePath)).length} TS/TSX</dd><dt>Validation</dt><dd>{output.run.validationStatus} · source emission only</dd><dt>Revision</dt><dd>{output.run.revision !== scope?.revision ? 'Previous saved revision · Generate to refresh' : 'Current saved revision'}</dd></>}</dl>
      {scope && <><strong>{scope.designs.length} saved designs</strong><table className="output-issue-table"><thead><tr><th>Page</th><th>Root</th><th>Status</th><th>Reason</th></tr></thead><tbody>{scope.designs.map(d => <tr key={d.pageId}><td>{d.pageKey}</td><td>{d.rootKind ?? 'Unknown'}</td><td>{d.status}</td><td>{d.status !== 'Candidate' ? d.reason : '—'}</td></tr>)}</tbody></table></>}
    </div>},
  ];
  return <Modal labelId="generate-project-title" wide className="generated-output-dialog" maximized={maximized} onClose={close}>
    <div className="modal-head"><h3 id="generate-project-title">Generated Output</h3><span className="grow"/>
      <button className="icon-mini" type="button" disabled={busy} aria-label={maximized ? 'Restore window' : 'Maximize window'} title={maximized ? 'Restore' : 'Maximize'} onClick={() => setMaximized(v => !v)}><Icon name={maximized ? 'collapse' : 'fit'}/></button>
      <button className="icon-mini" type="button" aria-label="Close" title="Close" disabled={busy} onClick={close}><Icon name="x"/></button></div>
    <div className="output-toolbar"><span className="output-toolbar-summary">{scope ? `${scope.modules} module(s) · ${scope.designs.length} saved design(s)` : scopeError ? 'Project scope unavailable' : 'Loading project scope…'}{output.run ? ` · ${output.run.generatedFileCount} files` : ''}</span><span className="grow"/>
      <button className={'btn sm' + (focusMode ? ' on' : '')} type="button" disabled={busy} aria-pressed={focusMode} title="Focus mode — temporarily hide both docks" onClick={() => setFocusMode(v => !v)}><Icon name="fit"/> Focus</button>
      <button className="btn sm" type="button" disabled={busy} onClick={() => reveal('details')}>Details</button>
      <button ref={generateButton} className="btn primary" type="button" disabled={disabled} onClick={() => void generate()}>{busy && <span className="output-spinner" aria-hidden="true"/>}{busy ? 'Generating…' : 'Generate'}</button></div>
    <div className="output-work-area" aria-busy={busy || loading}>
      <div className="output-work-content" ref={work}>
        <ReviewDockWorkspace storageKey="smartoffice:cg-v2:generated-output:gux-v2" defaultBottomPinned={false} focusMode={focusMode} attentionPanel={attention.panel || undefined} attentionRevision={attention.revision} panels={panels}
          explorer={<GeneratedFileExplorer key={output.run?.runId ?? 'empty'} nodes={output.nodes} selected={output.tabs.active} onSelect={output.open} refresh={output.refresh} busy={busy || output.latestLoading || output.treeLoading}/> }>
          <section className="output-right" aria-label="Generated source viewer">
            <GeneratedSourceTabs tabs={output.tabs} onSelect={output.open} onClose={output.close}/>
            {output.fileError ? <div className="output-placeholder" role="alert">{output.fileError} <button className="btn sm" onClick={output.retryFile}>Retry file</button></div> : output.content ? <GeneratedSourceViewer key={`${output.run?.runId}:${output.content.relativePath}`} file={output.content}/> : <div className="output-placeholder">{output.fileLoading ? 'Loading source…' : output.run ? 'Select a generated file from the explorer.' : 'Click Generate to write and preview source files.'}</div>}
          </section>
        </ReviewDockWorkspace>
      </div>
      {busy && <GenerationBusyOverlay/>}
    </div>
    <GenerationStatusBar busy={busy} loading={loading} run={output.run} revision={scope?.revision ?? ''} error={hasError ? 'Attention required' : ''} issueCount={issueCount} activePath={output.tabs.active} onIssues={() => reveal('issues')}/>
  </Modal>;
}
