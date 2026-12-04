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

const transactionId = () => crypto.randomUUID().replace(/-/g, '');

const statusTone = (status: string, operation?: string) => {
  if (operation === 'Retire' || status === 'Retire') return 'retire';
  if (status === 'Create') return 'create';
  if (status === 'Update') return 'update';
  if (status === 'Merge') return 'merge';
  if (status === 'Unchanged') return 'unchanged';
  if (status === 'Untracked' || status === 'DeletedExternally' || status === 'Conflict' || status === 'PreserveDeveloperChange')
    return 'warn';
  return 'neutral';
};
const conflictStatuses = ['Untracked', 'DeletedExternally', 'Conflict', 'PreserveDeveloperChange'];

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
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const [error, setError] = useState('');
  const [recoveryNotice, setRecoveryNotice] = useState('');
  const retry = useRef('');
  const rollbackRetry = useRef('');
  const abort = useRef<AbortController | null>(null);
  const mounted = useRef(true);
  const requestKey = JSON.stringify(generation);

  useEffect(() => {
    setPreview(null);
    setSelected([]);
    setChoices({});
    setCurrentId('');
    setReceipt(null);
    setRecoveryNotice('');
    setStopped(false);
    setHistory([]);
    setRollback(null);
    setRollbackSelection([]);
    setFilter('');
    rollbackRetry.current = '';
    retry.current = '';
  }, [requestKey, active?.workspaceId, active?.revision]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      abort.current?.abort();
    };
  }, []);

  const run = async (action: (signal: AbortSignal) => Promise<void>) => {
    const controller = new AbortController();
    abort.current = controller;
    setBusy(true);
    setError('');
    setStopped(false);
    setRecoveryNotice('');
    try {
      await action(controller.signal);
    } catch (failure: unknown) {
      if (!mounted.current) return;
      if (controller.signal.aborted) setStopped(true);
      else setError(getApiFailure(failure).message);
    } finally {
      if (abort.current === controller) abort.current = null;
      if (mounted.current) setBusy(false);
    }
  };
  const stop = () => {
    if (!abort.current || abort.current.signal.aborted) return;
    if (
      !window.confirm(
        'Stop this operation? Files already written are rolled back before the workspace returns to its previous state.',
      )
    )
      return;
    abort.current.abort();
  };
  const current = preview?.changes.find((change) => change.changeId === currentId);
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
    void run(async (signal) => {
      retry.current ||= transactionId();
      const result = await workspaceApi.apply(preview, selected, resolutions, retry.current, signal);
      if (!mounted.current) return;
      setReceipt(result);
      setPreview(null);
      setSelected([]);
      setHistory(await workspaceApi.history(active.workspaceId));
      await refresh();
    });
  };
  const needle = filter.trim().toLowerCase();
  const visibleChanges = preview
    ? preview.changes.filter(
        (change) => !needle || `${change.status} ${change.relativePath}`.toLowerCase().includes(needle),
      )
    : [];
  const visibleSelected =
    visibleChanges.length > 0 && visibleChanges.every((change) => selected.includes(change.changeId));
  const counts = preview
    ? {
        added: preview.changes.filter((change) => change.status === 'Create').length,
        updated: preview.changes.filter((change) => change.status === 'Update').length,
        unchanged: preview.changes.filter((change) => change.status === 'Unchanged').length,
        conflicts: preview.changes.filter((change) => conflictStatuses.includes(change.status)).length,
      }
    : null;

  if (!active)
    return (
      <p role="status" className="sync-alert notice">
        Configure a workspace to compare and apply source changes.
      </p>
    );
  return (
    <section className="sync-panel" aria-label="Workspace synchronization" aria-busy={busy}>
      <header className="sync-head">
        <div className="sync-head-main">
          <p className="sync-eyebrow">Workspace synchronization</p>
          <h4>{active.name}</h4>
          <p className="sync-meta">
            <span className="mono">{active.rootPath}</span>
            <span className="sync-dot" aria-hidden="true" />
            {active.metadataScope}
            <span className="sync-dot" aria-hidden="true" />
            {active.mode} workspace
          </p>
        </div>
        <div className="sync-actions">
          <button
            className="btn primary"
            disabled={
              busy || disabled || hrmsGenerationBlocked || (active.mode === 'New' && generation.scope !== 'SkeletonOnly' &&
                generation.scope !== 'SkeletonAndModules')
            }
            onClick={() =>
              void run(async (signal) => {
                const result = await workspaceApi.preview(active, generation, signal);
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
              void run(async (signal) => setHistory(await workspaceApi.history(active.workspaceId, signal)))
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
              void run(async (signal) => {
                await workspaceApi.recover(active.workspaceId, signal);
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
      </header>
      {active.mode === 'New' && generation.scope !== 'SkeletonOnly' &&
        generation.scope !== 'SkeletonAndModules' && (
        <p role="status" className="sync-alert notice">
          Initialize this project using the skeleton preview before generating business modules.
        </p>
      )}
      {hrmsGenerationBlocked && (
        <p role="status" className="sync-alert notice">
          Initialize a New workspace with Base first. In an Existing HRMS workspace, select one saved standard Page with complete React and .NET source.
        </p>
      )}
      {busy && (
        <div className="sync-busy" role="status">
          <span className="sync-spinner" aria-hidden="true" />
          <span>
            Working… A full Base apply copies thousands of files and can take several minutes. Keep this
            page open, or use Stop to cancel and roll back.
          </span>
          <button className="btn danger" onClick={stop}>
            Stop
          </button>
        </div>
      )}
      {recoveryNotice && (
        <p role="status" className="sync-alert success">
          {recoveryNotice}
        </p>
      )}
      {stopped && (
        <p role="status" className="sync-alert notice">
          Stopped. The server rolls back files written by a cancelled transaction. If the request had
          already finished, review History before comparing again.
        </p>
      )}
      {error && (
        <p role="alert" className="sync-alert error">
          {error}
        </p>
      )}
      {receipt && (
        <div className="sync-receipt" role="status">
          <span className={`status-pill ${receipt.state === 'Committed' ? 'create' : 'warn'}`}>
            {receipt.state}
          </span>
          <span>{receipt.created} created</span>
          <span>{receipt.updated} updated</span>
          <span>{receipt.skipped} skipped</span>
          <span>{receipt.retired ?? 0} retired</span>
          <span className="sync-muted">{receipt.buildStatus}</span>
        </div>
      )}
      {!preview && !busy && !receipt && history.length === 0 && (
        <div className="sync-empty-state">
          <p className="sync-empty-title">No comparison yet</p>
          <ol className="sync-steps">
            <li>
              <b>1. Compare</b>
              <span>Preview every file the generator will create, update or merge.</span>
            </li>
            <li>
              <b>2. Review</b>
              <span>Check the diff, resolve conflicts and choose which files to keep.</span>
            </li>
            <li>
              <b>3. Apply</b>
              <span>Write the approved files. Original bytes are backed up for rollback.</span>
            </li>
          </ol>
        </div>
      )}
      {preview && (
        <section className="sync-card">
          <header className="sync-card-head">
            <div>
              <h5>Proposed changes</h5>
              <p className="sync-muted">
                Preview expires {new Date(preview.expiresUtc).toLocaleTimeString()}.
              </p>
            </div>
            <button
              className="btn"
              disabled={busy}
              onClick={() =>
                void run(async (signal) =>
                  downloadBlob(hrmsCopy && active.mode === 'New' ? 'SmartOffice-HRMS-Base.zip' : 'SmartOffice-generated.zip', await workspaceApi.download(preview, signal)),
                )
              }
            >
              Download Generated ZIP
            </button>
          </header>
          {preview.diagnostics.length > 0 && (
            <ul className="sync-diagnostics">
              {preview.diagnostics.map((diagnostic, index) => (
                <li key={index}>
                  <span
                    role={diagnostic.severity === 'error' ? 'alert' : undefined}
                    className={diagnostic.severity === 'error' ? 'sync-diag-error' : undefined}
                  >
                    {diagnostic.message}
                  </span>
                </li>
              ))}
            </ul>
          )}
          {counts && (
            <div className="sync-stats">
              <div className="sync-stat">
                <b>{preview.changes.length}</b>
                <span>Files</span>
              </div>
              <div className="sync-stat create">
                <b>{counts.added}</b>
                <span>Added</span>
              </div>
              <div className="sync-stat update">
                <b>{counts.updated}</b>
                <span>Updated</span>
              </div>
              <div className="sync-stat">
                <b>{counts.unchanged}</b>
                <span>Unchanged</span>
              </div>
              <div className={`sync-stat ${counts.conflicts ? 'warn' : ''}`}>
                <b>{counts.conflicts}</b>
                <span>Need review</span>
              </div>
              <div className="sync-stat selected">
                <b>{selected.length}</b>
                <span>Selected</span>
              </div>
            </div>
          )}
          <div className="sync-toolbar">
            <button
              className="btn"
              disabled={busy}
              onClick={() => {
                setSelected(preview.changes.map((change) => change.changeId));
                retry.current = '';
                setError('');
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
                setError('');
              }}
            >
              Clear Selection
            </button>
            <span className="sync-counter">
              <b>
                {selected.length} of {preview.changes.length}
              </b>{' '}
              selected
            </span>
            <label className="sync-filter">
              <span>Filter</span>
              <input
                type="text"
                value={filter}
                placeholder="Path or status…"
                aria-label="Filter changes"
                onChange={(event) => setFilter(event.target.value)}
              />
            </label>
          </div>
          <div className="sync-table-wrap">
            <table className="sync-table">
              <thead>
                <tr>
                  <th className="sync-check-col">
                    <input
                      type="checkbox"
                      aria-label="Select all visible rows"
                      checked={visibleSelected}
                      disabled={busy || visibleChanges.length === 0}
                      onChange={(event) => {
                        const ids = visibleChanges.map((change) => change.changeId);
                        setSelected((old) =>
                          event.target.checked
                            ? Array.from(new Set([...old, ...ids]))
                            : old.filter((id) => !ids.includes(id)),
                        );
                        retry.current = '';
                        setError('');
                      }}
                    />
                  </th>
                  <th className="sync-status-col">Status</th>
                  <th>File</th>
                  <th>Notes</th>
                </tr>
              </thead>
              <tbody>
                {visibleChanges.map((change) => (
                  <tr
                    key={change.changeId}
                    className={currentId === change.changeId ? 'active' : ''}
                  >
                    <td className="sync-check-col">
                      <input
                        type="checkbox"
                        aria-label={`Select ${change.relativePath}`}
                        checked={selected.includes(change.changeId)}
                        onChange={(event) => {
                          setSelected((old) =>
                            event.target.checked
                              ? [...old, change.changeId]
                              : old.filter((id) => id !== change.changeId),
                          );
                          retry.current = '';
                          setError('');
                        }}
                      />
                    </td>
                    <td>
                      <span className={`status-pill ${statusTone(change.status, change.operation)}`}>
                        {change.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className="sync-file"
                        aria-pressed={currentId === change.changeId}
                        onClick={() => setCurrentId(change.changeId)}
                      >
                        {change.relativePath}
                      </button>
                    </td>
                    <td className="sync-notes">
                      {change.requiredChangeIds.length > 0 ? (
                        <span
                          title={change.requiredChangeIds
                            .map((id) => preview.changes.find((item) => item.changeId === id)?.relativePath ?? id)
                            .join('\n')}
                        >
                          Requires:{' '}
                          {change.requiredChangeIds
                            .map((id) => {
                              const requirement = preview.changes.find((item) => item.changeId === id);
                              return requirement ? requirement.relativePath.split('/').pop() : id;
                            })
                            .join(', ')}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
                {visibleChanges.length === 0 && (
                  <tr>
                    <td colSpan={4} className="sync-empty">
                      No files match this filter.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {current && (
            <section className="sync-review">
              <header className="sync-card-head">
                <div>
                  <h5>Review file</h5>
                  <p className="sync-muted mono">{current.relativePath}</p>
                </div>
                <span className={`status-pill ${statusTone(current.status, current.operation)}`}>
                  {current.status}
                </span>
              </header>
              <WorkspaceConflictReview
                change={current}
                choice={choices[currentId] ?? 'Automatic'}
                busy={busy}
                onChoice={updateChoice}
                onMerge={(content) =>
                  void run(async (signal) => {
                    const result = await workspaceApi.resolve(preview, {
                      changeId: currentId,
                      choice: 'ReviewedMerge',
                      mergedContent: content,
                    }, signal);
                    if (!mounted.current) return;
                    setPreview(result);
                    setChoices((old) => ({ ...old, [currentId]: 'UseMerged' }));
                    retry.current = '';
                  })
                }
              />
            </section>
          )}
          <div className="sync-footer">
            <p className="sync-muted">
              Applying writes the selected files to the workspace. Original bytes are backed up so the
              transaction can be rolled back.
            </p>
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
          </div>
        </section>
      )}
      {history.length > 0 && (
        <section className="sync-card">
          <header className="sync-card-head">
            <div>
              <h5>Operation history</h5>
              <p className="sync-muted">{history.length} transaction{history.length === 1 ? '' : 's'} recorded for this workspace.</p>
            </div>
          </header>
          <ul className="sync-history">
            {history.map((item) => (
              <li key={item.transactionId}>
                <div className="sync-history-main">
                  <code>{item.transactionId}</code>
                  <span className={`status-pill ${item.state === 'Committed' ? 'create' : 'warn'}`}>
                    {item.state}
                  </span>
                  <span className="sync-muted">{new Date(item.startedUtc).toLocaleString()}</span>
                </div>
                <button
                  className="btn"
                  disabled={busy || item.state !== 'Committed'}
                  onClick={() =>
                    void run(async (signal) => {
                      const next = await workspaceApi.rollbackPreview(active.workspaceId, item.transactionId, signal);
                      if (!mounted.current) return;
                      setRollback(next);
                      setRollbackSelection(next.paths);
                      rollbackRetry.current = '';
                    })
                  }
                >
                  Preview Rollback
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {rollback && (
        <section className="sync-card">
          <header className="sync-card-head">
            <div>
              <h5>Rollback review</h5>
              <p className="sync-muted">
                Restore the original bytes of a committed transaction, or remove files it created.
              </p>
            </div>
          </header>
          {rollback.supportsSelection && (
            <div className="sync-toolbar">
              <label className="sync-field">
                <span>Restore folder / module group</span>
                <select
                  defaultValue=""
                  onChange={(e) => {
                    const prefix = e.target.value;
                    setRollbackSelection(rollback.paths.filter((path) => !prefix || path.startsWith(prefix + '/')));
                    rollbackRetry.current = '';
                  }}
                >
                  <option value="">Entire operation (all affected files)</option>
                  {Array.from(new Set(rollback.paths.flatMap((path) => {
                    const parts = path.split('/');
                    return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join('/'));
                  }))).sort().map((folder) => <option key={folder} value={folder}>{folder}</option>)}
                </select>
              </label>
              <button className="btn" disabled={busy} onClick={() => { setRollbackSelection(rollback.paths); rollbackRetry.current = ''; }}>Select All</button>
              <button className="btn" disabled={busy} onClick={() => { setRollbackSelection([]); rollbackRetry.current = ''; }}>Clear Selection</button>
            </div>
          )}
          {rollback.supportsSelection && (
            <p className="sync-alert notice">
              Only selected files are restored or removed if newly created. Partial rollback can leave
              dependent files out of sync; review before running the application.
            </p>
          )}
          <ul className="sync-paths">
            {rollback.paths.map((path) => (
              <li key={path}>
                {rollback.supportsSelection ? (
                  <label>
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={rollbackSelection.includes(path)}
                      onChange={(e) => {
                        setRollbackSelection((old) => e.target.checked ? [...old, path] : old.filter((item) => item !== path));
                        rollbackRetry.current = '';
                      }}
                    />
                    <span className="mono">{path}</span>
                  </label>
                ) : (
                  <span className="mono">{path}</span>
                )}
              </li>
            ))}
          </ul>
          {rollback.conflicts.map((path) => (
            <p role="alert" className="sync-alert error" key={path}>
              Changed since apply: {path}
            </p>
          ))}
          <div className="sync-footer">
            <p className="sync-muted">Database changes are not rolled back.</p>
            <button
              className="btn danger"
              disabled={busy || !rollbackSelection.length || rollback.conflicts.some((path) => rollbackSelection.includes(path))}
              onClick={() => {
                if (!window.confirm('Restore the selected original bytes and remove files created by this operation? Database changes are not rolled back.')) return;
                void run(async (signal) => {
                  rollbackRetry.current ||= transactionId();
                  setReceipt(
                    await workspaceApi.rollback(active.workspaceId, rollback, rollbackRetry.current, rollback.supportsSelection ? rollbackSelection : undefined, signal),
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
        </section>
      )}
    </section>
  );
}
