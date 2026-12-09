import { useEffect, useState } from 'react';
import type { WorkspaceChange, WorkspaceResolution } from '../../models/generation/Workspace';
import FileComparer from '../fileReview/FileComparer';
import SourceViewer from '../fileReview/SourceViewer';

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
    setBaseline(false);
  }, [change]);
  if (change.contentKind === 'Binary')
    return (
      <div>
        <p>
          Binary asset: {change.currentHash ?? 'Absent'} → {change.generatedHash}
        </p>
        <label>
          Resolution{' '}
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
    <div>
      <label className="row">
        Resolution{' '}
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
      {choice === 'AcceptGenerated' && (
        <p role="status">Applying will replace the current file and record generated ownership.</p>
      )}
      <FileComparer
        original={change.currentContent ?? null}
        generated={
          choice === 'UseMerged'
            ? (change.mergedContent ?? change.generatedContent)
            : change.generatedContent
        }
      />
      {!sqlReview && <details>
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
      </details>}
      {sqlReview && <p>Review SQL as a whole file. File synchronization never executes SQL.</p>}
      <button className="btn" onClick={() => setBaseline((value) => !value)}>
        Pinned baseline reference
      </button>
      {baseline && <SourceViewer content={change.baselineContent ?? null}/>}
    </div>
  );
}
