import { workspaceApi } from '../../api/workspaceApi';
import { useWorkspaceSession } from '../../workspace/WorkspaceSession';
import WorkspaceSyncPanel from '../changeManagement/WorkspaceSyncPanel';
import { useEffect, useRef, useState } from 'react';
import { loadReferenceModules, loadStandardModuleCandidates, loadStandardModuleSelection, referenceModules as supported } from '../../api/referenceModuleApi';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import { generationApi } from '../../api/generationApi';
import { downloadBlob } from '../../lib/download';
import type { GeneratedArtifact, GenerationArtifactType } from '../../models/generation/Generation';
import type {
  ModuleGenerationSelection,
  ModuleContractPreview,
  ProjectGenerationRequest,
  ProjectGenerationResult,
  ProjectPlan,
  RegistryScan,
} from '../../models/generation/ProjectGeneration';
import type { DepartmentWorkspaceReview, WorkspaceReceipt } from '../../models/generation/Workspace';
import { getApiFailure } from '../../util/httpClient';
import Modal from '../ui/Modal';
import GeneratedCodeDiff from '../changeManagement/GeneratedCodeDiff';

const types: GenerationArtifactType[] = [
  'TypeScriptModel',
  'FormSchema',
  'FormTsx',
  'ReactList',
  'ReactDetail',
  'ReactModule',
  'CSharpModule',
  'SqlModule',
];

export default function ProjectGenerationDialog({ onClose }: { onClose: () => void }) {
  const session = useWorkspaceSession();
  const [modules, setModules] = useState<ModuleGenerationSelection[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [standardPages, setStandardPages] = useState<DesignerPage[]>([]);
  const [standardPageId, setStandardPageId] = useState<number | null>(null);
  const [standardContract, setStandardContract] = useState<ModuleContractPreview | null>(null);
  const [standardError, setStandardError] = useState('');
  const [standardSelection, setStandardSelection] = useState<ModuleGenerationSelection | null>(null);
  const [standardCore, setStandardCore] = useState<GeneratedArtifact[]>([]);
  const [standardFile, setStandardFile] = useState('');
  const [standardIncludeSql, setStandardIncludeSql] = useState(false);
  const [standardFull, setStandardFull] = useState(false);
  const [standardPlanFingerprint, setStandardPlanFingerprint] = useState('');
  const [artifacts, setArtifacts] = useState<GenerationArtifactType[]>(
    types.filter((type) => type !== 'SqlModule'),
  );
  const [includeDependencies, setIncludeDependencies] = useState(true);
  const [mode, setMode] = useState<ProjectGenerationRequest['outputMode']>('GeneratedFilesOnly');
  const [plan, setPlan] = useState<ProjectPlan | null>(null);
  const [result, setResult] = useState<ProjectGenerationResult | null>(null);
  const [departmentReview, setDepartmentReview] = useState<GeneratedArtifact[] | null>(null);
  const [reviewLayer, setReviewLayer] = useState<'React' | '.NET' | 'SQL table' | 'SQL metadata' | 'integration'>('React');
  const [integrationFingerprint, setIntegrationFingerprint] = useState('');
  const [workspaceReview, setWorkspaceReview] = useState<DepartmentWorkspaceReview | null>(null);
  const [departmentSelection, setDepartmentSelection] = useState<string[]>([]);
  const [departmentReceipt, setDepartmentReceipt] = useState<WorkspaceReceipt | null>(null);
  const [file, setFile] = useState('');
  const [view, setView] = useState<'generated' | 'original' | 'compare'>('generated');
  const [scan, setScan] = useState<RegistryScan | null>(null);
  const [moves, setMoves] = useState<string[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const request = useRef<AbortController | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    request.current = controller;
    loadStandardModuleCandidates().then((pages) => {
      if (!controller.signal.aborted) setStandardPages(pages);
    }).catch((failure: unknown) => {
      if (!controller.signal.aborted) setStandardError(getApiFailure(failure).message);
    });
    loadReferenceModules()
      .then((saved) => {
        if (!controller.signal.aborted) {
          setModules(saved);
          setSelected(saved.map((module) => module.moduleId));
        }
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) setError(getApiFailure(failure).message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => {
      controller.abort();
      request.current?.abort();
    };
  }, []);
  const clear = () => {
    setPlan(null);
    setResult(null);
    setDepartmentReview(null);
    setIntegrationFingerprint('');
    setWorkspaceReview(null);
    setDepartmentSelection([]);
    setDepartmentReceipt(null);
    setFile('');
  };
  const buildRequest = (): ProjectGenerationRequest => ({
    modules: modules.filter((m) => selected.includes(m.moduleId)),
    artifactTypes: artifacts,
    outputMode: mode,
    includeRelocationDependencies: includeDependencies,
  });
  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    const controller = new AbortController();
    request.current?.abort();
    request.current = controller;
    setBusy(true);
    setError('');
    try {
      await action(controller.signal);
    } catch (failure: unknown) {
      if (!controller.signal.aborted) {
        setError(getApiFailure(failure).message);
        clear();
      }
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  };
  const standardRequest = (selection: ModuleGenerationSelection): ProjectGenerationRequest => ({
    modules: [selection],
    artifactTypes: standardIncludeSql ? ['ReactModule', 'CSharpModule', 'SqlModule'] : ['ReactModule', 'CSharpModule'],
    outputMode: 'GeneratedFilesOnly',
    includeRelocationDependencies: false,
  });
  const clearStandardOutput = () => {
    setStandardCore([]);
    setStandardFile('');
    setStandardFull(false);
    setStandardPlanFingerprint('');
  };
  const shownArtifacts = departmentReview ?? result?.artifacts;
  const current = shownArtifacts?.find((a) => a.relativePath === file);
  const department = modules.find((m) => m.moduleId === 'departments');
  return (
    <Modal labelId="project-generation-title" onClose={onClose}>
      <div className="modal-head">
        <h3 id="project-generation-title">Generate Project</h3>
      </div>
      <div className="dialog-body" style={{ flex: 1 }}>
        <p role="status">Historical reference generation is unavailable while its AC01 alignment remains pending. Use saved Pages under New standard modules. Existing static modules remain protected.</p>
        <fieldset disabled>
          <legend>Historical reference modules</legend>
          {supported.map((m) => (
            <label key={m.moduleId} className="row">
              <input
                type="checkbox"
                disabled={!modules.some((x) => x.moduleId === m.moduleId)}
                checked={selected.includes(m.moduleId)}
                onChange={(e) => {
                  setSelected((old) =>
                    e.target.checked ? [...old, m.moduleId] : old.filter((x) => x !== m.moduleId),
                  );
                  clear();
                }}
              />
              {m.label}
            </label>
          ))}
        </fieldset>
        <fieldset disabled={busy}>
          <legend>New standard modules — source generation</legend>
          <select aria-label="Saved standard Page" value={standardPageId ?? ''} onChange={(event) => {
            setStandardPageId(event.target.value ? Number(event.target.value) : null);
            setStandardContract(null);
            setStandardSelection(null);
            clearStandardOutput();
            setStandardError('');
          }}>
            <option value="">Select a saved Page</option>
            {standardPages.map((page) => <option key={page.PageID} value={page.PageID}>{page.PageTitle} ({page.PageKey})</option>)}
          </select>
          <button className="btn" disabled={standardPageId === null} onClick={() => {
            const page = standardPages.find((item) => item.PageID === standardPageId);
            if (!page) return;
            setStandardError('');
            clearStandardOutput();
            setStandardContract(null);
            setStandardSelection(null);
            void run(async (signal) => {
              const selection = await loadStandardModuleSelection(page);
              const preview = await generationApi.previewStandardContract(selection, signal);
              if (!signal.aborted) {
                setStandardContract(preview);
                setStandardSelection(selection);
              }
            });
          }}>Prepare module contract</button>
          <button className="btn" disabled={!standardContract || !standardSelection} onClick={() => void run(async (signal) => {
            if (!standardSelection) return;
            clearStandardOutput();
            setStandardError('');
            try {
              // Use the revision shown in the prepared contract, not a silently refreshed revision.
              const preview = await generationApi.previewStandardCore(standardSelection, signal);
              if (!signal.aborted) {
                setStandardCore(preview.artifacts);
                setStandardFile(preview.artifacts[0]?.relativePath ?? '');
              }
            } catch (failure: unknown) {
              if (!signal.aborted) {
                setStandardError(getApiFailure(failure).message);
                setStandardContract(null);
                setStandardSelection(null);
              }
            }
          })}>Preview core source (review only)</button>
          <label className="row">
            <input type="checkbox" checked={standardIncludeSql} onChange={e => { setStandardIncludeSql(e.target.checked); clearStandardOutput(); setStandardError(''); }} />
            Include canonical Project SQL source (requires a verified simple physical table)
          </label>
          <button className="btn" disabled={!standardContract || !standardSelection} onClick={() => void run(async (signal) => {
            if (!standardSelection) return;
            clearStandardOutput();
            setStandardError('');
            try {
              const preview = await generationApi.previewProject(standardRequest(standardSelection), signal);
              if (!signal.aborted) {
                setStandardCore(preview.artifacts);
                setStandardFile(preview.artifacts[0]?.relativePath ?? '');
                setStandardFull(true);
                setStandardPlanFingerprint(preview.plan.fingerprint);
              }
            } catch (failure: unknown) {
              if (!signal.aborted) setStandardError(getApiFailure(failure).message);
            }
          })}>Preview full module source (review only)</button>
          <button className="btn" disabled={!standardSelection || !standardFull || !standardPlanFingerprint} onClick={() => void run(async (signal) => {
            if (!standardSelection || !standardPlanFingerprint || !standardFull) return;
            setStandardError('');
            try {
              const blob = await generationApi.downloadProject({ ...standardRequest(standardSelection), expectedPlanFingerprint: standardPlanFingerprint }, signal);
              if (!signal.aborted) downloadBlob('SmartOffice-generated-module-source.zip', blob);
            } catch (failure: unknown) {
              if (!signal.aborted) {
                clearStandardOutput();
                setStandardError(getApiFailure(failure).message);
              }
            }
          })}>Download reviewed module source</button>
          {standardError && <p role="alert">{standardError}</p>}
          {standardCore.length > 0 && <div>
            <p role="status">{standardFull ? 'Module source preview. Use the workspace Compare and Apply controls below to integrate it, then build and verify the target. SQL source requires separate manual review and execution.' : 'Core source preview. Preview the complete module before integrating its dependencies through the workspace controls below.'}</p>
            <select aria-label="Standard core artifact" value={standardFile} onChange={event => setStandardFile(event.target.value)}>
              {standardCore.map(artifact => <option key={artifact.relativePath} value={artifact.relativePath}>{artifact.relativePath}</option>)}
            </select>
            <pre style={{ maxHeight: '360px', overflow: 'auto' }}>{standardCore.find(artifact => artifact.relativePath === standardFile)?.content}</pre>
          </div>}
          {standardContract && <div>
            <p>Page {standardContract.pageId} · Table {standardContract.tableId} · Grid {standardContract.gridId}</p>
            <p>List {standardContract.listTabId} · Detail {standardContract.detailTabId}</p>
            <p>Placed controls: {standardContract.visibleFormColumnIds.length} · Physical columns: {standardContract.physicalColumnCount}</p>
            <p>Prospective paths (no files generated or applied):</p>
            <ul>{standardContract.artifactPaths.map((path) => <li key={path}>{path}</li>)}</ul>
            <p>{standardContract.pendingCapabilities.length
              ? `Remaining source capabilities: ${standardContract.pendingCapabilities.join(', ')}`
              : 'No unresolved source capabilities for this module. Build and verify the generated target after Apply.'}</p>
          </div>}
        </fieldset>
        <fieldset disabled>
          <legend>Historical reference artifacts</legend>
          {types.map((t) => (
            <label className="row" key={t}>
              <input
                type="checkbox"
                checked={artifacts.includes(t)}
                onChange={(e) => {
                  if (t === 'SqlModule' && e.target.checked && mode === 'CompleteTargetProject') setMode('GeneratedFilesOnly');
                  if (!e.target.checked && mode === 'CuratedProject' && ['SqlModule', 'ReactModule', 'CSharpModule'].includes(t)) setMode('GeneratedFilesOnly');
                  setArtifacts((old) =>
                    e.target.checked ? [...old, t] : old.filter((x) => x !== t),
                  );
                  clear();
                }}
              />
              {t}
            </label>
          ))}
        </fieldset>
        <label className="row">
          <input
            type="checkbox"
            disabled
            checked={includeDependencies}
            onChange={(e) => {
              setIncludeDependencies(e.target.checked);
              clear();
            }}
          />
          Include relocated generated dependencies and consumers
        </label>
        <label className="row">
          Output{' '}
          <select
            disabled
            value={mode}
            onChange={(e) => {
              setMode(e.target.value as ProjectGenerationRequest['outputMode']);
              clear();
            }}
          >
            <option value="GeneratedFilesOnly">Generated files only</option>
            <option value="CompleteTargetProject" disabled={artifacts.includes('SqlModule')}>Complete target project copy</option>
            <option value="CuratedProject" disabled={!artifacts.includes('SqlModule') || !artifacts.includes('ReactModule') || !artifacts.includes('CSharpModule')}>Curated React + .NET + SQL project ZIP</option>
          </select>
        </label>
        <div className="row">
          <button
            className="btn"
            disabled
            onClick={() =>
              void run(async (signal) => {
                clear();
                const next = await generationApi.plan(buildRequest(), signal);
                if (!signal.aborted) setPlan(next);
              })
            }
          >
            Build Plan
          </button>
          <button
            className="btn"
            disabled
            onClick={() =>
              void run(async (signal) => {
                const next = await generationApi.previewProject(
                  { ...buildRequest(), expectedPlanFingerprint: plan!.fingerprint },
                  signal,
                );
                if (!signal.aborted) {
                  setResult(next);
                  setFile(next.artifacts[0]?.relativePath ?? '');
                }
              })
            }
          >
            Preview Files
          </button>
          <button
            className="btn"
            disabled={busy || !!departmentReview}
            onClick={() =>
              void run(async (signal) => {
                const next = session.active
                  ? await workspaceApi.scan(session.active, signal)
                  : await generationApi.scanRegistry(signal);
                if (!signal.aborted) {
                  setScan(next);
                  setMoves([]);
                }
              })
            }
          >
            Refresh Registry
          </button>
        </div>
        <fieldset disabled>
          <legend>Historical Department review — alignment pending</legend>
          <button className="btn" disabled={busy || !department} onClick={() => void run(async (signal) => {
            clear();
            setScan(null);
            setMoves([]);
            const next = await generationApi.previewDec01DepartmentReact({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
            }, signal);
            if (!signal.aborted) {
              setReviewLayer('React');
              setDepartmentReview(next);
              setFile(next[0]?.relativePath ?? '');
              setView('generated');
            }
          })}>Preview Department React (Dec01)</button>
          <button className="btn" disabled={busy || !department} onClick={() => void run(async (signal) => {
            clear();
            setScan(null);
            setMoves([]);
            const next = await generationApi.previewDec01DepartmentBackend({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
            }, signal);
            if (!signal.aborted) {
              setReviewLayer('.NET');
              setDepartmentReview(next);
              setFile(next[0]?.relativePath ?? '');
              setView('generated');
            }
          })}>Preview Department .NET (Dec01)</button>
          <button className="btn" disabled={busy || !department} onClick={() => void run(async (signal) => {
            clear();
            setScan(null);
            setMoves([]);
            const next = await generationApi.previewDec01DepartmentTable({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
            }, signal);
            if (!signal.aborted) {
              setReviewLayer('SQL table');
              setDepartmentReview([next]);
              setFile(next.relativePath);
              setView('generated');
            }
          })}>Preview Department SQL Table (Dec01)</button>
          <button className="btn" disabled={busy || !department} onClick={() => void run(async (signal) => {
            clear();
            setScan(null);
            setMoves([]);
            const next = await generationApi.previewDec01DepartmentMetadata({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
            }, signal);
            if (!signal.aborted) {
              setReviewLayer('SQL metadata');
              setDepartmentReview([next]);
              setFile(next.relativePath);
              setView('generated');
            }
          })}>Preview Department SQL Metadata (Dec01)</button>
          <button className="btn" disabled={busy || !department} onClick={() => void run(async (signal) => {
            clear();
            setScan(null);
            setMoves([]);
            const next = await generationApi.previewDec01DepartmentIntegration({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
            }, signal);
            if (!signal.aborted) {
              setReviewLayer('integration');
              setDepartmentReview(next.artifacts);
              setIntegrationFingerprint(next.fingerprint);
              setFile(next.artifacts[0]?.relativePath ?? '');
              setView('compare');
            }
          })}>Preview Department Integration (Dec01)</button>
          {departmentReview && <p role="status">Dec01 Department {reviewLayer} review only — {departmentReview.length} artifacts. {reviewLayer === 'integration' ? (session.active?.mode === 'Existing' ? 'Fresh source export or reviewed Department-only copy: generated module, protected management popup and three pinned registration restorations.' : 'Fresh source export only: select an existing HRMS workspace for reviewed Apply.') : 'Individual files can be downloaded; protected popups, registration and Apply are not included.'} {reviewLayer === 'SQL table' && 'Fresh DDL for review only; table already exists in HRMS Base. Do not execute on an existing database.'} {reviewLayer === 'SQL metadata' && 'Shared database: Final Save is sufficient. Manual script for a separate compatible development database only; backup and explicit approval required. No structural replacement or SQL execution.'}</p>}
          {departmentReview && reviewLayer === 'integration' && session.active?.mode === 'Existing' && (
            <section aria-label="Department workspace conflict review">
              <button className="btn" disabled={busy || !integrationFingerprint || !department} onClick={() => void run(async (signal) => {
                setWorkspaceReview(null);
                const next = await workspaceApi.reviewDepartment(session.active!, {
                  pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
                  expectedFingerprint: integrationFingerprint,
                }, signal);
                if (!signal.aborted) {
                  setWorkspaceReview(next);
                  setDepartmentSelection(next.entries.filter(entry => entry.canApply).map(entry => entry.relativePath));
                }
              })}>Compare Existing HRMS (read only)</button>
              <p role="status">Compare is read-only. Apply copies only eligible reviewed Department paths, with a local backup. Untracked differences and protected changes block Apply.</p>
              {workspaceReview && workspaceReview.workspaceId === session.active.workspaceId &&
                workspaceReview.workspaceRevision === session.active.revision && workspaceReview.integrationFingerprint === integrationFingerprint && (
                <div>
                  <table><thead><tr><th>Apply</th><th>Path</th><th>Ownership</th><th>Status</th></tr></thead><tbody>
                    {workspaceReview.entries.map(entry => <tr key={entry.relativePath}>
                      <td><input type="checkbox" aria-label={`Apply ${entry.relativePath}`} checked={departmentSelection.includes(entry.relativePath)}
                        disabled={busy || !entry.canApply || workspaceReview.requiresCompleteInstall}
                        onChange={e => setDepartmentSelection(old => e.target.checked ? [...old, entry.relativePath] : old.filter(path => path !== entry.relativePath))} /></td>
                      <td>{entry.relativePath}</td><td>{entry.ownership}</td><td>{entry.status}</td></tr>)}
                  </tbody></table>
                  {workspaceReview.requiresCompleteInstall && <p>Initial installation includes all missing dependencies together.</p>}
                  <button className="btn primary" disabled={busy || !workspaceReview.workspaceFingerprint || !departmentSelection.length ||
                    workspaceReview.entries.some(entry => !entry.canApply && entry.status !== 'AlreadyMatches')}
                    onClick={() => {
                      if (!window.confirm(`Copy ${departmentSelection.length} reviewed Department files into ${session.active!.rootPath}? Existing changed files will be backed up. No SQL will be executed.`)) return;
                      void run(async (signal) => {
                        const receipt = await workspaceApi.applyDepartment(session.active!, {
                          pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
                          expectedFingerprint: integrationFingerprint,
                        }, workspaceReview, departmentSelection, crypto.randomUUID().replace(/-/g, ''));
                        if (!signal.aborted) {
                          clear();
                          setDepartmentReceipt(receipt);
                        }
                      });
                    }}>Apply Department with Backup</button>
                </div>
              )}
            </section>
          )}
          {departmentReceipt && <p role="status">Department operation {departmentReceipt.transactionId}: {departmentReceipt.created} created, {departmentReceipt.updated} updated. Open History below to restore files.</p>}
        </fieldset>
        {busy && <p role="status">Working…</p>}
        {error && (
          <p role="alert" className="ws-error">
            {error}
          </p>
        )}
        {scan && (
          <div>
            <h4>Registry inventory</h4>
            {scan.discoveryNotice && <p role="status">{scan.discoveryNotice}</p>}
            {scan.findings
              .filter((f) => f.status !== 'Present')
              .map((f) => (
                <div key={f.artifactId} className="row">
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy || !f.canApply}
                      checked={moves.includes(f.artifactId)}
                      onChange={(e) =>
                        setMoves((old) =>
                          e.target.checked
                            ? [...old, f.artifactId]
                            : old.filter((x) => x !== f.artifactId),
                        )
                      }
                    />
                    {f.artifactId} · {f.status}
                  </label>
                  <span>{f.candidates.join(', ') || f.desiredPath}</span>
                  {f.baselineConsumers?.length ? (
                    <details>
                      <summary>Original consumers requiring review</summary>
                      {f.baselineConsumers.map((p) => (
                        <div key={p}>{p}</div>
                      ))}
                    </details>
                  ) : null}
                </div>
              ))}
            {scan.cSharpSources?.length ? (
              <details>
                <summary>
                  C# namespace and type inventory ({scan.cSharpSources.length} files)
                </summary>
                {scan.cSharpSources.map((f) => (
                  <div key={f.path}>
                    <strong>{f.path}</strong>
                    {f.types.map((t, i) => (
                      <div key={i}>
                        {t.namespace}.{t.name} ({t.accessibility})
                      </div>
                    ))}
                    {f.parseErrors > 0 && <span>Parse errors: {f.parseErrors}</span>}
                  </div>
                ))}
              </details>
            ) : null}
            <button
              className="btn"
              disabled={busy || !moves.length}
              onClick={() => {
                if (
                  window.confirm(
                    'Apply selected exact-content moves to generator path overrides? The target source will not be modified.',
                  )
                )
                  void run(async (signal) => {
                    let next: RegistryScan;
                    if (session.active) {
                      const workspace = await workspaceApi.applyRegistry(
                        session.active,
                        scan.fingerprint,
                        moves,
                      );
                      next = await workspaceApi.scan(workspace, signal);
                      await session.refresh();
                    } else
                      next = await generationApi.applyRegistry(scan.fingerprint, moves, signal);
                    if (!signal.aborted) {
                      setScan(next);
                      setMoves([]);
                      clear();
                    }
                  });
              }}
            >
              Apply Reviewed Moves
            </button>
          </div>
        )}
        {plan && (
          <div>
            <h4>File Plan</h4>
            {plan.diagnostics.map((d, i) => (
              <p key={i} role="status">
                {d.message}
              </p>
            ))}
            {plan.artifacts
              .filter((a) => a.action === 'Generate')
              .map((a) => (
                <details key={a.artifact.artifactId}>
                  <summary>{a.artifact.relativePath}</summary>
                  {a.fileDependencies?.map((dependency) => (
                    <div key={dependency}>Requires: {dependency}</div>
                  ))}
                  <pre className="form-schema-code">
                    {a.imports
                      .map(
                        (i) =>
                          `${i.typeOnly ? 'type ' : ''}${i.localName ? `${i.name} as ${i.localName}` : i.name} ← ${i.specifier}`,
                      )
                      .join('\n')}
                  </pre>
                </details>
              ))}
            {plan.relocationImports?.length ? (
              <details open>
                <summary>Relocation import review</summary>
                {plan.relocationImports.map((change, i) => (
                  <div key={i}>
                    <strong>{change.consumerPath}</strong>
                    <p>
                      {change.action}: {change.originalSpecifier} → {change.proposedSpecifier}
                    </p>
                  </div>
                ))}
              </details>
            ) : null}
            <details>
              <summary>Existing references</summary>
              {plan.artifacts
                .filter((a) => a.action === 'Reference')
                .map((a) => (
                  <div key={a.artifact.artifactId}>{a.artifact.originalRelativePath}</div>
                ))}
            </details>
          </div>
        )}
        {shownArtifacts && (
          <div>
            <label className="row">
              File{' '}
              <select value={file} onChange={(e) => setFile(e.target.value)}>
                {shownArtifacts.map((a) => (
                  <option key={a.relativePath}>{a.relativePath}</option>
                ))}
              </select>
            </label>
            <div className="row">
              {(['generated', 'original', 'compare'] as const).map((v) => (
                <button
                  key={v}
                  className="btn"
                  aria-pressed={v === view}
                  onClick={() => setView(v)}
                >
                  {v}
                </button>
              ))}
            </div>
            {current?.diagnostics.map((d, i) => (
              <p key={i} role="status">
                {d.message}
              </p>
            ))}
            {current &&
              (view === 'compare' ? (
                <GeneratedCodeDiff
                  original={current.originalContent ?? ''}
                  generated={current.content}
                />
              ) : (
                <pre className="form-schema-code">
                  {view === 'original' ? current.originalContent : current.content}
                </pre>
              ))}
          </div>
        )}
        {artifacts.includes('SqlModule') && (
          <p role="status">SQL synchronization writes review files only, never executes SQL. Structural metadata replacement requires explicit operator approval in its separate script.</p>
        )}
        {!departmentReview && <WorkspaceSyncPanel
          generation={standardSelection ? standardRequest(standardSelection) : { ...buildRequest(), outputMode: 'GeneratedFilesOnly' }}
          disabled={busy || !standardSelection}
        />}
      </div>
      <div className="modal-foot">
        <button className="btn" onClick={onClose}>
          Close
        </button>
        <button
          className="btn"
          disabled={busy || !current}
          onClick={() => {
            if (current)
              downloadBlob(
                current.relativePath.split('/').pop()!,
                new Blob([current.content], { type: 'text/plain' }),
              );
          }}
        >
          Download File
        </button>
        {departmentReview && reviewLayer === 'integration' && <button className="btn primary"
          disabled
          onClick={() => void run(async (signal) => {
            const blob = await generationApi.downloadDec01DepartmentIntegration({
              pageId: department!.pageId, childTabId: 1102, expectedRevision: department!.expectedRevision,
              expectedFingerprint: integrationFingerprint,
            }, signal);
            if (!signal.aborted) downloadBlob('SmartOffice-HRMS-Department-Review.zip', blob);
          })}>Download Fresh HRMS Review ZIP</button>}
        <button
          className="btn primary"
          disabled
          onClick={() =>
            void run(async (signal) => {
              const blob = await generationApi.downloadProject(
                { ...buildRequest(), expectedPlanFingerprint: plan!.fingerprint },
                signal,
              );
              if (!signal.aborted) downloadBlob('SmartOffice-generated.zip', blob);
            })
          }
        >
          Download ZIP
        </button>
      </div>
    </Modal>
  );
}
