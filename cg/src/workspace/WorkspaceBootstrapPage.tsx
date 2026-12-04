import { useEffect, useState } from 'react';
import { loadReferenceModules, referenceModules } from '../api/referenceModuleApi';
import WorkspaceSyncPanel from '../components/generation/WorkspaceSyncPanel';
import type { ModuleGenerationSelection, ProjectGenerationRequest } from '../models/generation/ProjectGeneration';
import { getApiFailure } from '../util/httpClient';
import { useWorkspaceSession } from './WorkspaceSession';
import { AC01_CONTRACT, BASE_PROJECT_CONTRACT, isHrmsBaseContract } from '../models/generation/Workspace';

export default function WorkspaceBootstrapPage() {
  const { configure, active: workspace } = useWorkspaceSession();
  const hrmsCopy = isHrmsBaseContract(workspace?.targetContract);
  const [combined, setCombined] = useState(false);
  const [includeSql, setIncludeSql] = useState(false);
  const [modules, setModules] = useState<ModuleGenerationSelection[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!combined || hrmsCopy) return;
    let active = true;
    setLoading(true);
    setError('');
    setModules([]);
    setSelected([]);
    loadReferenceModules()
      .then((saved) => {
        if (!active) return;
        setModules(saved);
        setSelected(saved.map((module) => module.moduleId));
      })
      .catch((failure: unknown) => {
        if (active) setError(getApiFailure(failure).message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [combined, hrmsCopy]);

  const includeModules = combined && !hrmsCopy;
  const generation: ProjectGenerationRequest = {
    modules: includeModules ? modules.filter((module) => selected.includes(module.moduleId)) : [],
    artifactTypes: includeModules ? (includeSql ? ['ReactModule', 'CSharpModule', 'SqlModule'] : ['ReactModule', 'CSharpModule']) : [],
    outputMode: 'GeneratedFilesOnly',
    scope: includeModules ? 'SkeletonAndModules' : 'SkeletonOnly',
  };
  const contractNote = workspace?.targetContract === BASE_PROJECT_CONTRACT || workspace?.targetContract === 'SmartOffice-HRMS-AR02-20261202'
    ? 'Current Base Project — AR03.'
    : workspace?.targetContract === AC01_CONTRACT
      ? 'AC01 Base — December 2.'
      : 'HRMS Base — December 1.';

  return (
    <div className="setup-shell">
      <header className="setup-topbar">
        <div className="setup-brand">
          <span className="setup-mark" aria-hidden="true">SO</span>
          <div>
            <strong>SmartOffice Code Generator</strong>
            <span>Workspace initialization</span>
          </div>
        </div>
        <button className="btn" onClick={configure}>
          Switch Workspace
        </button>
      </header>
      <main className="setup-main">
        <div className="setup-hero">
          <p className="setup-eyebrow">Workspace setup</p>
          <h1>Initialize Project</h1>
          <p className="setup-lede">Preview the reusable infrastructure, then approve the files to create.</p>
        </div>

        <section className="setup-card" aria-label="Target workspace">
          <header className="setup-card-head">
            <div>
              <p className="setup-label">Target workspace</p>
              <h2>{workspace?.name ?? 'Workspace'}</h2>
              <p className="setup-path">
                <span className="mono">{workspace?.rootPath}</span>
                <span className="sync-dot" aria-hidden="true" />
                {workspace?.metadataScope}
              </p>
            </div>
            <span className="status-pill create">Ready to preview</span>
          </header>
          {hrmsCopy ? (
            <p role="status" className="setup-note">
              {contractNote} Initialize the complete reviewed Base first, then generate new standard modules from saved Pages in the existing workspace. Static modules are preserved.
            </p>
          ) : (
            <p className="setup-note">
              Choose whether the first generation includes the complete business modules committed in this
              workspace, or only the shared infrastructure.
            </p>
          )}
          {!hrmsCopy && (
            <label className="setup-check">
              <input type="checkbox" checked={combined} onChange={(event) => setCombined(event.target.checked)} />
              <span>
                <strong>Include complete business modules</strong>
                <small>Generate the React and .NET source for saved Pages along with the shared Base.</small>
              </span>
            </label>
          )}
          {includeModules && (
            <div className="setup-options">
              <header className="setup-card-head compact">
                <div>
                  <p className="setup-label">Saved Pages</p>
                  <h3>Committed reference modules</h3>
                </div>
                {loading && <span className="sync-muted">Loading committed revisions…</span>}
              </header>
              <label className="setup-check">
                <input type="checkbox" checked={includeSql} onChange={(event) => setIncludeSql(event.target.checked)} />
                <span>
                  <strong>Include SQL Server 2019 setup and migration files</strong>
                  <small>Reviewed scripts only. Nothing is executed automatically.</small>
                </span>
              </label>
              <div className="setup-modules" aria-busy={loading}>
                {referenceModules.map((module) => (
                  <label className="setup-check" key={module.moduleId}>
                    <input
                      type="checkbox"
                      disabled={!modules.some((item) => item.moduleId === module.moduleId)}
                      checked={selected.includes(module.moduleId)}
                      onChange={(event) => setSelected((old) => event.target.checked
                        ? [...old, module.moduleId] : old.filter((id) => id !== module.moduleId))}
                    />
                    <span><strong>{module.label}</strong></span>
                  </label>
                ))}
              </div>
              {error && (
                <p role="alert" className="sync-alert error">
                  {error}
                </p>
              )}
              {!loading && !error && modules.length === 0 && (
                <p role="status" className="sync-alert notice">
                  No committed reference modules found.
                </p>
              )}
            </div>
          )}
        </section>

        <WorkspaceSyncPanel
          key={JSON.stringify(generation)}
          generation={generation}
          disabled={includeModules && (loading || generation.modules.length === 0)}
        />
      </main>
    </div>
  );
}
