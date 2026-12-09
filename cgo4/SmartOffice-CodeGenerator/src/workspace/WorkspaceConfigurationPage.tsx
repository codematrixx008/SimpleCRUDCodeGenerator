import { useEffect, useState } from 'react';
import { workspaceApi } from '../api/workspaceApi';
import type {
  LocalWorkspaceRequest,
  LocalWorkspaceStatus,
  WorkspaceContext,
  WorkspaceValidation,
} from '../models/generation/Workspace';
import { getApiFailure } from '../util/httpClient';

// The server supplies host-specific roots. The browser never guesses a local drive.
function suggestLocation(root: string | null | undefined, name: string): string {
  if (!root || !name.trim()) return '';
  let leaf = name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^[. ]+|[. ]+$/g, '').slice(0, 80).replace(/[. ]+$/g, '');
  if (!leaf) leaf = 'Workspace';
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(leaf)) leaf = '_' + leaf;
  const separator = root.includes('\\') ? '\\' : '/';
  return root.replace(/[/\\]+$/, '') + separator + leaf;
}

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
  const [useSuggestedPath, setUseSuggestedPath] = useState(true);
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
  const managed = request.mode === 'GenerationOnly' && request.outputStorage === 'Managed';
  const suggestion = managed || request.mode === 'Existing' ? '' : suggestLocation(
    request.mode === 'New' ? status?.defaultProjectRoot : status?.defaultOutputRoot, request.name);
  const effectiveRequest = { ...request, rootPath: managed ? '' : useSuggestedPath && suggestion ? suggestion : request.rootPath };
  const canTest = !!status && !!request.name.trim() && (managed || !!effectiveRequest.rootPath.trim()) && !busy;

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
            <legend>Registered workspaces</legend>
            {status.registered.map((item) => (
              <button className="btn local-setup-project" key={item.workspaceId}
                onClick={() => void run(async () => onSelect(await workspaceApi.selectLocal(item.workspaceId)))}>
                <strong>{item.name}{item.mode === 'GenerationOnly' ? ' · Generation Only' : ''}</strong><span>{item.rootPath}</span>
              </button>
            ))}
        </fieldset>
        )}
        <fieldset className="local-setup-fields" disabled={busy || !status}>
          <legend>{request.mode === 'GenerationOnly' ? 'Generated Output' : 'Target Project'}</legend>
          <label className="local-setup-field">
            <span>{request.mode === 'GenerationOnly' ? 'Workspace name' : 'Project name'}</span>
            <input value={request.name} maxLength={100} onChange={(event) => update({ name: event.target.value })} />
          </label>
          <label className="local-setup-field">
            <span>Project mode</span>
            <select value={request.mode} onChange={(event) => { const mode = event.target.value as LocalWorkspaceRequest['mode']; setUseSuggestedPath(true); update({ mode, outputStorage: mode === 'GenerationOnly' ? 'LocalFolder' : undefined, rootPath: '' }); }}>
              <option value="Existing">Existing Project</option>
              <option value="New">New Project</option>
              <option value="GenerationOnly">Generation Only</option>
            </select>
          </label>
          {request.mode === 'GenerationOnly' && <label className="local-setup-field">
            <span>Output storage</span><select value={request.outputStorage ?? 'LocalFolder'} onChange={event => { setUseSuggestedPath(true); update({ outputStorage: event.target.value as LocalWorkspaceRequest['outputStorage'], rootPath: '' }); }}>
              <option value="LocalFolder">Windows / backend folder</option><option value="Managed">Managed storage</option>
            </select>
          </label>}
          {(request.mode !== 'GenerationOnly' || request.outputStorage !== 'Managed') && <label className="local-setup-field">
            <span>{request.mode === 'GenerationOnly' ? 'Output location' : 'Project location'}</span>
            <input value={effectiveRequest.rootPath} placeholder={request.mode === 'GenerationOnly' ? 'E:\\GeneratedProjects\\HRMS' : 'D:\\GitRepo\\SmartOffice'} onChange={(event) => { setUseSuggestedPath(false); update({ rootPath: event.target.value }); }} />
          </label>}
          {((request.mode === 'New' && status?.defaultProjectRoot === null) ||
            (request.mode === 'GenerationOnly' && !managed && status?.defaultOutputRoot === null)) &&
            <p className="local-setup-remember">The configured default location is invalid. Enter an absolute path or correct the backend default location setting.</p>}
          {!!suggestion && !useSuggestedPath && <button type="button" className="btn" onClick={() => { setUseSuggestedPath(true); update({ rootPath: '' }); }}>Use default location</button>}
          {request.mode === 'GenerationOnly' && <p className="local-setup-remember">No BootstrapSource copy. A committed metadata baseline is captured on Save. {request.outputStorage === 'Managed' ? 'The backend prepares managed storage and allocates an empty folder on Save.' : 'Use the suggested output path or choose a different empty directory.'}</p>}
          {request.mode === 'New' && <p className="local-setup-remember">New Project uses the sibling BootstrapSource by default, or the configured override. The source is verified before initialization.</p>}
        </fieldset>
        {error && <p role="alert" className="ws-error">{error}</p>}
        {!status && !error && <p role="status">Loading local configuration…</p>}
        {!status && error && <button className="btn" onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Retry</button>}
        {validation && <p role="status">{validation.canonicalRoot} · {validation.notice}</p>}
        <div className="local-setup-actions">
          {onCancel && <button className="btn" disabled={busy} onClick={onCancel}>Cancel</button>}
          <span className="local-setup-remember">Storage defaults are resolved by the backend.</span>
          <button className="btn" disabled={!canTest} onClick={() => void run(async () => {
            setValidation(null);
            setValidation(await workspaceApi.validateLocal(effectiveRequest));
          })}>Test Configuration</button>
          <button className="btn primary" disabled={busy || !validation} onClick={() => void run(async () => {
            onSelect(await workspaceApi.saveLocal(effectiveRequest));
          })}>Save &amp; Continue</button>
        </div>
      </section>
    </main>
  );
}
