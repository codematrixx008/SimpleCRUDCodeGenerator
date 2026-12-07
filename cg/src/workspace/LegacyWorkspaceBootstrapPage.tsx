import { useEffect, useState } from 'react';
import { loadReferenceModules, referenceModules } from '../api/referenceModuleApi';
import WorkspaceSyncPanel from '../components/changeManagement/WorkspaceSyncPanel';
import type { ModuleGenerationSelection, ProjectGenerationRequest } from '../models/generation/ProjectGeneration';
import { getApiFailure } from '../util/httpClient';
import { useWorkspaceSession } from './WorkspaceSession';
import { AC01_CONTRACT, BASE_PROJECT_CONTRACT, isHrmsBaseContract } from '../models/generation/Workspace';

export default function LegacyWorkspaceBootstrapPage() {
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

  return (
    <main className="ws-content">
      <h2>Initialize Project</h2>
      <p>Preview the reusable infrastructure, then approve the files to create.</p>
      <button className="btn" onClick={configure}>
        Switch Workspace
      </button>
      {hrmsCopy ? (
        <p role="status">{(workspace?.targetContract === BASE_PROJECT_CONTRACT || workspace?.targetContract === 'SmartOffice-HRMS-AR02-20261202') ? 'Current Base Project — AR03.' : workspace?.targetContract === AC01_CONTRACT ? 'AC01 Base — December 2.' : 'HRMS Base — December 1.'} Initialize the complete reviewed Base first, then generate new standard modules from saved Pages in the existing workspace. Static modules are preserved.</p>
      ) : (
        <label className="row">
          <input type="checkbox" checked={combined} onChange={(event) => setCombined(event.target.checked)} />
          Include complete business modules (React and .NET)
        </label>
      )}
      {includeModules && (
        <fieldset disabled={loading}>
          <legend>Committed reference modules</legend>
          <label className="row">
            <input type="checkbox" checked={includeSql} onChange={(event) => setIncludeSql(event.target.checked)} />
            Include reviewed SQL Server 2019 setup and migration files (manual execution only)
          </label>
          {referenceModules.map((module) => (
            <label className="row" key={module.moduleId}>
              <input
                type="checkbox"
                disabled={!modules.some((item) => item.moduleId === module.moduleId)}
                checked={selected.includes(module.moduleId)}
                onChange={(event) => setSelected((old) => event.target.checked
                  ? [...old, module.moduleId] : old.filter((id) => id !== module.moduleId))}
              />
              {module.label}
            </label>
          ))}
          {loading && <p role="status">Loading committed revisions…</p>}
          {error && <p role="alert">{error}</p>}
          {!loading && !error && modules.length === 0 && <p role="status">No committed reference modules found.</p>}
        </fieldset>
      )}
      <WorkspaceSyncPanel
        key={JSON.stringify(generation)}
        generation={generation}
        disabled={includeModules && (loading || generation.modules.length === 0)}
      />
    </main>
  );
}
