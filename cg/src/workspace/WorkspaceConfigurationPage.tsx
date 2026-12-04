import { useEffect, useState } from 'react';
import { workspaceApi } from '../api/workspaceApi';
import type {
  LocalWorkspaceRequest,
  LocalWorkspaceStatus,
  WorkspaceContext,
  WorkspaceValidation,
} from '../models/generation/Workspace';
import { getApiFailure } from '../util/httpClient';

export default function WorkspaceConfigurationPage({
  onSelect,
  onCancel,
  initialError = '',
}: {
  onSelect: (workspace: WorkspaceContext) => void;
  onCancel?: () => void;
  initialError?: string;
}) {
  const [request, setRequest] = useState<LocalWorkspaceRequest>({
    name: 'SmartOffice',
    rootPath: '',
    mode: 'Existing',
  });
  const [status, setStatus] = useState<LocalWorkspaceStatus | null>(null);
  const [validation, setValidation] = useState<WorkspaceValidation | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(initialError);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    workspaceApi.localStatus().then((result) => {
      if (!active) return;
      setStatus(result);
      setError(result.restoreError ?? '');
    }).catch((failure: unknown) => {
      if (active) setError(getApiFailure(failure).message);
    });
    return () => { active = false; };
  }, [attempt]);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure: unknown) {
      setError(getApiFailure(failure).message);
    } finally {
      setBusy(false);
    }
  };
  const update = (next: Partial<LocalWorkspaceRequest>) => {
    setRequest((current) => ({ ...current, ...next }));
    setValidation(null);
    setError('');
  };
  const canTest = !!status && !!request.name.trim() && !!request.rootPath.trim() && !busy;

  return (
    <main className="ws-content local-setup">
      <section className="local-setup-panel" aria-labelledby="local-setup-title">
        <div className="ws-page-head">
          <h1 id="local-setup-title">Local Development Setup</h1>
        </div>
        <div className="local-setup-fields">
          <label className="local-setup-field">
            <span>Code Generator</span>
            <input value={status?.generatorLocation ?? ''} readOnly />
          </label>
        </div>
        {!!status?.registered.length && (
          <fieldset className="local-setup-fields" disabled={busy}>
            <legend>Registered projects</legend>
            {status.registered.map((item) => (
              <button className="btn local-setup-project" key={item.workspaceId}
                onClick={() => void run(async () => onSelect(await workspaceApi.selectLocal(item.workspaceId)))}>
                <strong>{item.name}</strong><span>{item.rootPath}</span>
              </button>
            ))}
          </fieldset>
        )}
        <fieldset className="local-setup-fields" disabled={busy || !status}>
          <legend>Target Project</legend>
          <label className="local-setup-field">
            <span>Project name</span>
            <input value={request.name} maxLength={100} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="local-setup-field">
            <span>Project mode</span>
            <select value={request.mode} onChange={(event) => update({ mode: event.target.value as LocalWorkspaceRequest['mode'] })}>
              <option value="Existing">Existing Project</option>
              <option value="New">New Project</option>
            </select>
          </label>
          <label className="local-setup-field">
            <span>Project location</span>
            <input value={request.rootPath} placeholder="D:\GitRepo\SmartOffice" onChange={(event) => update({ rootPath: event.target.value })} />
          </label>
        </fieldset>
        {error && <p role="alert" className="ws-error">{error}</p>}
        {!status && !error && <p role="status">Loading local configuration…</p>}
        {!status && error && <button className="btn" onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Retry</button>}
        {validation && <p role="status">{validation.canonicalRoot} · {validation.notice}</p>}
        <div className="local-setup-actions">
          {onCancel && <button className="btn" disabled={busy} onClick={onCancel}>Cancel</button>}
          <span className="local-setup-remember">Configuration is saved automatically.</span>
          <button className="btn" disabled={!canTest} onClick={() => void run(async () => {
            setValidation(null);
            setValidation(await workspaceApi.validateLocal(request));
          })}>Test Configuration</button>
          <button className="btn primary" disabled={busy || !validation} onClick={() => void run(async () => {
            onSelect(await workspaceApi.saveLocal(request));
          })}>Save &amp; Continue</button>
        </div>
      </section>
    </main>
  );
}
