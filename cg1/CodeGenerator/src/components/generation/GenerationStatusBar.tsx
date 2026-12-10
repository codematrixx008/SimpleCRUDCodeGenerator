import type { GenerationRunInfo } from '../../models/generation/GeneratedOutput';
import { sourceLanguage } from '../../model/generatedSourceExplorer';
export default function GenerationStatusBar({busy, loading, run, revision, error, issueCount, onIssues, activePath}: {
  busy: boolean; loading: boolean; run: GenerationRunInfo | null; revision: string; error: string;
  issueCount: number; onIssues: () => void; activePath: string;
}) {
  const stale = !!run && !!revision && run.revision !== revision;
  return <div className="output-status" aria-live="polite">
    <span className={error ? 'output-status-error' : run && !busy && !loading && !stale ? 'output-status-ok' : ''}>
      {busy ? <><span className="output-spinner" aria-hidden="true"/> Generating…</> : loading ? 'Loading output…' : error ? 'Generation / preview needs attention' : stale ? 'Previous saved revision' : run ? 'Source emission completed' : 'Ready'}
    </span>
    {run && <span title="Published source file count">{run.generatedFileCount} files</span>}
    <button type="button" className="output-status-link" disabled={busy} onClick={onIssues} title="Show issues and review notes">Issues ({issueCount})</button>
    <span className="grow"/>
    <span className="output-status-secondary">Read-only · no target changes</span>
    {activePath && <span>{sourceLanguage(activePath)} · UTF-8</span>}
  </div>;
}
