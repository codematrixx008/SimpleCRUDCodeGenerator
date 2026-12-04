import { useEffect, useState } from 'react';
import type { WorkspaceChange, WorkspaceResolution } from '../../models/generation/Workspace';
import GeneratedCodeDiff from './GeneratedCodeDiff';

export default function WorkspaceConflictReview({
  change,
  choice,
  busy,
  onChoice,
  onMerge,
}: {
  change: WorkspaceChange;
  choice: WorkspaceResolution['choice'];
  busy: boolean;
  onChoice: (choice: WorkspaceResolution['choice']) => void;
  onMerge: (content: string) => void;
}) {
  const [text, setText] = useState(change.mergedContent ?? change.generatedContent);
  const [baseline, setBaseline] = useState(false);
  const sqlReview = change.relativePath.endsWith('.sql');
  useEffect(() => {
    setText(change.mergedContent ?? change.generatedContent);
  }, [change]);
  if (change.contentKind === 'Binary')
    return (
      <div className="sync-review-body">
        <p className="sync-alert notice">
          Binary asset: <span className="mono">{change.currentHash ?? 'Absent'}</span> →{' '}
          <span className="mono">{change.generatedHash}</span>
        </p>
        <label className="sync-field">
          <span>Resolution</span>
          <select
            disabled={busy}
            value={choice}
            onChange={(event) => onChoice(event.target.value as WorkspaceResolution['choice'])}
          >
            <option value="Automatic">Automatic (safe changes only)</option>
            <option value="KeepCurrent">Keep current asset</option>
            <option value="AcceptGenerated">Approve generated asset replacement</option>
          </select>
        </label>
      </div>
    );
  return (
    <div className="sync-review-body">
      <div className="sync-review-bar">
        <label className="sync-field">
          <span>Resolution</span>
          <select
            disabled={busy}
            value={choice}
            onChange={(event) => onChoice(event.target.value as WorkspaceResolution['choice'])}
          >
            <option value="Automatic">Automatic (safe changes only)</option>
            <option value="KeepCurrent">Keep current source</option>
            <option value="AcceptGenerated">Accept generated; replace/adopt source</option>
            {change.status === 'Merge' && <option value="UseMerged">Approve reviewed merge</option>}
          </select>
        </label>
        {sqlReview && (
          <p className="sync-hint">Review SQL as a whole file. File synchronization never executes SQL.</p>
        )}
      </div>
      {choice === 'AcceptGenerated' && (
        <p role="status" className="sync-alert notice">
          Applying will replace the current file and record generated ownership.
        </p>
      )}
      <div className="sync-diff">
        <GeneratedCodeDiff
          original={change.currentContent ?? ''}
          generated={
            choice === 'UseMerged'
              ? (change.mergedContent ?? change.generatedContent)
              : change.generatedContent
          }
        />
      </div>
      {!sqlReview && (
        <details className="sync-details">
          <summary>Edit merged source for review</summary>
          <textarea
            className="form-schema-code"
            aria-label="Merged source"
            value={text}
            disabled={busy}
            onChange={(event) => setText(event.target.value)}
            style={{ width: '100%', minHeight: 240 }}
          />
          <button className="btn" disabled={busy} onClick={() => onMerge(text)}>
            Validate and Preview Merge
          </button>
        </details>
      )}
      <div className="sync-review-foot">
        <button className="btn" aria-expanded={baseline} onClick={() => setBaseline((value) => !value)}>
          {baseline ? 'Hide pinned baseline' : 'Show pinned baseline'}
        </button>
      </div>
      {baseline && <pre className="form-schema-code sync-baseline">{change.baselineContent}</pre>}
    </div>
  );
}
