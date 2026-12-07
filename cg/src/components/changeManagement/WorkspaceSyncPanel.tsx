import { downloadBlob } from '../../lib/download';
import { useEffect, useRef, useState } from 'react';
import { workspaceApi } from '../../api/workspaceApi';
import type { ProjectGenerationRequest } from '../../models/generation/ProjectGeneration';
import type {
  WorkspaceChangeSet,
  WorkspaceHistory,
  WorkspaceReceipt,
  WorkspaceResolution,
  WorkspaceRollbackPreview,
} from '../../models/generation/Workspace';
import { getApiFailure } from '../../util/httpClient';
import { useWorkspaceSession } from '../../workspace/WorkspaceSession';
import { isHrmsBaseContract } from '../../models/generation/Workspace';
import WorkspaceConflictReview from './WorkspaceConflictReview';
import FileExplorer from '../fileReview/FileExplorer';
import FileReviewWorkspace from '../fileReview/FileReviewWorkspace';

const transactionId = () => crypto.randomUUID().replace(/-/g, '');

export default function WorkspaceSyncPanel({
  generation,
  disabled = false,
}: {
  generation: ProjectGenerationRequest;
  disabled?: boolean;
}) {
  const { active, refresh } = useWorkspaceSession();
  const hrmsCopy = isHrmsBaseContract(active?.targetContract);
  const hrmsGenerationBlocked = hrmsCopy && !(
    (active?.mode === 'New' && generation.scope === 'SkeletonOnly') ||
    (active?.mode === 'Existing' && (generation.scope ?? 'SelectedArtifacts') === 'SelectedArtifacts' &&
      !generation.design && generation.modules.length === 1 &&
      generation.artifactTypes.includes('ReactModule') && generation.artifactTypes.includes('CSharpModule'))
  );
  const [preview, setPreview] = useState<WorkspaceChangeSet | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [choices, setChoices] = useState<Record<string, WorkspaceResolution['choice']>>({});
  const [currentId, setCurrentId] = useState('');
  const [receipt, setReceipt] = useState<WorkspaceReceipt | null>(null);
  const [history, setHistory] = useState<WorkspaceHistory[]>([]);
  const [rollback, setRollback] = useState<WorkspaceRollbackPreview | null>(null);
  const [rollbackSelection, setRollbackSelection] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const retry = useRef('');
  const rollbackRetry = useRef('');
  const mounted = useRef(true);
  const requestKey = JSON.stringify(generation);

  useEffect(() => {
    setPreview(null);
    setSelected([]);
    setChoices({});
    setCurrentId('');
    setReceipt(null);
    setRecoveryNotice('');
    setHistory([]);
    setRollback(null);
    setRollbackSelection([]);
    rollbackRetry.current = '';
    retry.current = '';
  }, [requestKey, active?.workspaceId, active?.revision]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    setRecoveryNotice('');
    try {
      await action();
    } catch (failure: unknown) {
      if (mounted.current) setError(getApiFailure(failure).message);
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const changesById = new Map(preview?.changes.map(change => [change.changeId, change] as const) ?? []);
  const changesByPath = new Map(preview?.changes.map(change => [change.relativePath, change] as const) ?? []);
  const selectedPaths = new Set(selected.map(id => changesById.get(id)?.relativePath).filter((path): path is string => !!path));
  const current = changesById.get(currentId);
  const updateChoice = (choice: WorkspaceResolution['choice']) => {
    setChoices((old) => ({ ...old, [currentId]: choice }));
    retry.current = '';
  };
  const apply = () => {
    if (!preview || !active) return;
    const resolutions = selected.map((changeId) => ({
      changeId,
      choice: choices[changeId] ?? ('Automatic' as const),
    }));
    if (
      resolutions.some((r) => r.choice === 'AcceptGenerated') &&
      !window.confirm(
        'Replace or adopt the selected files with the exact generated content shown? Original bytes will be backed up.',
      )
    )
      return;
    void run(async () => {
      retry.current ||= transactionId();
      const result = await workspaceApi.apply(preview, selected, resolutions, retry.current);
      if (!mounted.current) return;
      setReceipt(result);
      setPreview(null);
      setSelected([]);
      setHistory(await workspaceApi.history(active.workspaceId));
      await refresh();
    });
  };

  if (!active)
    return <p role="status">Configure a workspace to compare and apply source changes.</p>;
  return (
    <section aria-label="Workspace synchronization">
      <h4>Workspace · {active.name}</h4>
      <p>
        {active.rootPath} · {active.metadataScope}
      </p>
      <div className="row">
        <button
          className="btn"
          disabled={
            busy || disabled || hrmsGenerationBlocked || (active.mode === 'New' && generation.scope !== 'SkeletonOnly' &&
              generation.scope !== 'SkeletonAndModules')
          }
          onClick={() =>
            void run(async () => {
              const result = await workspaceApi.preview(active, generation);
              if (!mounted.current) return;
              setPreview(result);
              setSelected([]);
              setChoices({});
              setCurrentId(result.changes[0]?.changeId ?? '');
              setReceipt(null);
              retry.current = '';
            })
          }
        >
          Compare Workspace
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() =>
            void run(async () => setHistory(await workspaceApi.history(active.workspaceId)))
          }
        >
          History
        </button>
        <button
          className="btn"
          disabled={busy}
          onClick={() => {
            if (
              !window.confirm(
                'Recover interrupted transactions? Conflicting developer edits will be preserved.',
              )
            )
              return;
            void run(async () => {
              await workspaceApi.recover(active.workspaceId);
              if (!mounted.current) return;
              setPreview(null);
              setSelected([]);
              setChoices({});
              setCurrentId('');
              setRollback(null);
              setReceipt(null);
              retry.current = '';
              setHistory(await workspaceApi.history(active.workspaceId));
              setRecoveryNotice('Recovery check completed. Compare the workspace again.');
              await refresh();
            });
          }}
        >
          Recover Interrupted Transaction
        </button>
      </div>
      {active.mode === 'New' && generation.scope !== 'SkeletonOnly' &&
        generation.scope !== 'SkeletonAndModules' && (
        <p role="status">
          Initialize this project using the skeleton preview before generating business modules.
        </p>
      )}
      {hrmsGenerationBlocked && <p role="status">Initialize a New workspace with Base first. In an Existing HRMS workspace, select one saved standard Page with complete React and .NET source.</p>}
      {busy && <p role="status">Working…</p>}
      {recoveryNotice && <p role="status">{recoveryNotice}</p>}
      {error && (
        <p role="alert" className="ws-error">
          {error}
        </p>
      )}
      {receipt && (
        <p role="status">
          {receipt.state}: {receipt.created} created · {receipt.updated} updated · {receipt.skipped}{' '}
          skipped · {receipt.retired ?? 0} retired. {receipt.buildStatus}
        </p>
      )}
      {preview && (
        <>
          <button
            className="btn"
            disabled={busy}
            onClick={() =>
              void run(async () =>
                downloadBlob(hrmsCopy && active.mode === 'New' ? 'SmartOffice-HRMS-Base.zip' : 'SmartOffice-generated.zip', await workspaceApi.download(preview)),
              )
            }
          >
            Download Generated ZIP
          </button>
          <p>Preview expires {new Date(preview.expiresUtc).toLocaleTimeString()}.</p>
          {preview.diagnostics.map((diagnostic, index) => (
            <p key={index} role={diagnostic.severity === 'error' ? 'alert' : 'status'}>
              {diagnostic.message}
            </p>
          ))}
          <div className="row">
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                setSelected(preview.changes.map((change) => change.changeId));
                retry.current = '';
              }}
            >
              Select All Changes
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                setSelected([]);
                retry.current = '';
              }}
            >
              Clear Selection
            </button>
            <span>
              {selected.length} of {preview.changes.length} selected
            </span>
          </div>
          <FileReviewWorkspace explorer={<FileExplorer files={preview.changes} selected={current?.relativePath ?? ''}
            initiallyExpanded={preview.changes.length < 100}
            onSelect={path => { const change = changesByPath.get(path); if (change) setCurrentId(change.changeId); }}
            approval={{ checked: selectedPaths, disabled: busy, onToggle: (path, checked) => {
              const change = changesByPath.get(path);
              if (!change) return;
              setSelected(old => checked ? [...new Set([...old, change.changeId])] : old.filter(id => id !== change.changeId));
              retry.current = '';
            } }}/>}>
            <section className="file-review-host-inspector" aria-label="Selected change review">
              {current ? <>
                <h4>{current.status} · {current.relativePath}</h4>
                {current.operation !== 'Retire' && <button className="btn" type="button" disabled={busy} onClick={() => void run(async () => downloadBlob(current.relativePath.split('/').pop() ?? 'source', await workspaceApi.downloadFile(preview, current.changeId)))}>Download generated file</button>}
                {current.requiredChangeIds.length > 0 && <p>Requires: {current.requiredChangeIds.map(id => changesById.get(id)?.artifactId ?? id).join(', ')}</p>}
                <WorkspaceConflictReview change={current} choice={choices[currentId] ?? 'Automatic'} busy={busy}
                  onChoice={updateChoice}
                  onMerge={(content) => void run(async () => {
                    const result = await workspaceApi.resolve(preview, { changeId: currentId, choice: 'ReviewedMerge', mergedContent: content });
                    if (!mounted.current) return;
                    setPreview(result);
                    setChoices(old => ({ ...old, [currentId]: 'UseMerged' }));
                    retry.current = '';
                  })}/>
              </> : <p>Select a file to review.</p>}
            </section>
          </FileReviewWorkspace>
          <button
            className="btn primary"
            disabled={
              busy ||
              hrmsGenerationBlocked ||
              !selected.length ||
              (active.mode === 'New' && selected.length !== preview.changes.length) ||
              preview.diagnostics.some((d) => d.severity === 'error')
            }
            onClick={apply}
          >
            Apply Selected Changes
          </button>
        </>
      )}
      {history.length > 0 && (
        <details open>
          <summary>Operation history</summary>
          {history.map((item) => (
            <div className="row" key={item.transactionId}>
              <span>
                {item.transactionId} · {item.state} · {new Date(item.startedUtc).toLocaleString()}
              </span>
              <button
                className="btn"
                disabled={busy || item.state !== 'Committed' || item.scope === 'BootstrapRollback'}
                onClick={() =>
                  void run(async () => {
                    const next = await workspaceApi.rollbackPreview(active.workspaceId, item.transactionId);
                    if (!mounted.current) return;
                    setRollback(next);
                    setRollbackSelection(next.paths);
                    rollbackRetry.current = '';
                  })
                }
              >
                Preview Rollback
              </button>
            </div>
          ))}
        </details>
      )}
      {rollback && (
        <div>
          <h4>Rollback review</h4>
          {rollback.supportsSelection && (
            <>
              <label>Restore folder / module group{' '}
                <select defaultValue="" onChange={e => {
                  const prefix = e.target.value;
                  setRollbackSelection(rollback.paths.filter(path => !prefix || path.startsWith(prefix + '/')));
                  rollbackRetry.current = '';
                }}>
                  <option value="">Entire operation (all affected files)</option>
                  {Array.from(new Set(rollback.paths.flatMap(path => {
                    const parts = path.split('/');
                    return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
                  }))).sort().map(folder => <option key={folder} value={folder}>{folder}</option>)}
                </select>
              </label>
              <button className="btn" disabled={busy} onClick={() => { setRollbackSelection(rollback.paths); rollbackRetry.current = ''; }}>Select All</button>
              <button className="btn" disabled={busy} onClick={() => { setRollbackSelection([]); rollbackRetry.current = ''; }}>Clear Selection</button>
              <p>Only selected files are restored or removed if newly created. Partial rollback can leave dependent files out of sync; review before running the application.</p>
            </>
          )}
          {rollback.paths.map((path) => (
            <div key={path}>{rollback.supportsSelection ? <label><input type="checkbox" disabled={busy} checked={rollbackSelection.includes(path)} onChange={e => {
              setRollbackSelection(old => e.target.checked ? [...old, path] : old.filter(item => item !== path));
              rollbackRetry.current = '';
            }} />{path}</label> : path}</div>
          ))}
          {rollback.conflicts.map((path) => (
            <p role="alert" key={path}>
              Changed since apply: {path}
            </p>
          ))}
          <button
            className="btn"
            disabled={busy || !rollbackSelection.length || (!rollback.supportsSelection ? rollback.conflicts.length > 0 : rollback.conflicts.some(path => rollbackSelection.includes(path)))}
            onClick={() => {
              if (!window.confirm('Restore the selected original bytes and remove files created by this operation? Database changes are not rolled back.')) return;
              void run(async () => {
                rollbackRetry.current ||= transactionId();
                setReceipt(
                  await workspaceApi.rollback(active.workspaceId, rollback, rollbackRetry.current, rollback.supportsSelection ? rollbackSelection : undefined),
                );
                setRollback(null);
                setPreview(null);
                setHistory(await workspaceApi.history(active.workspaceId));
                await refresh();
              });
            }}
          >
            Apply Reviewed Rollback
          </button>
        </div>
      )}
    </section>
  );
}
