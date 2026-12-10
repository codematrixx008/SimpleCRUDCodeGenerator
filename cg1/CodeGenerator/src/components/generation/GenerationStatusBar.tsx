import type { GenerationRunInfo } from '../../models/generation/GeneratedOutput';
export default function GenerationStatusBar({busy, loading, run, revision, error}: {busy: boolean; loading: boolean; run: GenerationRunInfo | null; revision: string; error: string}) {
  return <div className="output-status" aria-live="polite">
    {busy ? <span role="status"><span className="output-spinner"/> Generating source files…</span> : loading ? <span>Checking latest output…</span> : run ? <span>{run.generatedFileCount} source files · {run.artifacts.filter(a => a.relativePath.endsWith('.cs')).length} C# · {run.artifacts.filter(a => /\.tsx?$/.test(a.relativePath)).length} TS/TSX</span> : <span>No successful generation selected.</span>}
    {run && !busy && <span className="muted">{run.revision !== revision ? 'Previous saved revision · Generate to refresh' : 'Completed output · source emission only'}</span>}
    {error && <span className="output-error" role="alert">{error}</span>}
  </div>;
}
