import { useMemo } from 'react';
import { diffSource } from '../../model/generationDiff';

export default function GeneratedCodeDiff({ original, generated }: { original: string; generated: string }) {
  const lines = useMemo(() => diffSource(original, generated), [original, generated]);
  if (!lines) return <>
    <p role="status">Source is too large for an exact line diff. Showing complete sources.</p>
    <div className="generation-diff-fallback">
      <div><strong>Original</strong><pre className="form-schema-code" tabIndex={0}>{original}</pre></div>
      <div><strong>Generated</strong><pre className="form-schema-code" tabIndex={0}>{generated}</pre></div>
    </div>
  </>;
  const added = lines.filter(line => line.kind === 'added').length;
  const removed = lines.filter(line => line.kind === 'removed').length;
  return <>
    <p role="status" className="generation-diff-summary">{added} added · {removed} removed · {lines.length - added - removed} unchanged</p>
    <div className="form-schema-code generation-diff" tabIndex={0} aria-label="Original versus generated line diff">
      {lines.map((line, index) => <div key={index} className={`generation-diff-line ${line.kind}`}>
        <span aria-hidden="true">{line.oldLine ?? ''}</span>
        <span aria-hidden="true">{line.newLine ?? ''}</span>
        <span aria-hidden="true">{line.kind === 'added' ? '+' : line.kind === 'removed' ? '−' : ' '}</span>
        <code>{line.text || ' '}</code>
      </div>)}
    </div>
  </>;
}
