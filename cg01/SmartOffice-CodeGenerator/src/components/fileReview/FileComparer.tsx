import { useMemo, useState } from 'react';
import { splitPreviewDiff } from '../../model/freshModelPreview';
import type { DiffLine } from '../../model/generationDiff';
import SourceViewer from './SourceViewer';
import './fileReview.css';
function DiffCell({ line, side }: { line?: DiffLine; side: 'left' | 'right' }) {
  return <div className={`fresh-diff-cell ${line?.kind ?? 'empty'}`}><span className="fresh-line-number" aria-hidden="true">{side === 'left' ? line?.oldLine : line?.newLine}</span><span className="fresh-line-mark" aria-hidden="true">{line?.kind === 'added' ? '+' : line?.kind === 'removed' ? '−' : ''}</span><code>{line?.text || ' '}</code></div>;
}
export default function FileComparer({ original, generated, compact = false }: { original: string | null; generated: string; compact?: boolean }) {
  const [message, setMessage] = useState('');
  const copy = (value: string) => void Promise.resolve().then(() => navigator.clipboard.writeText(value)).then(() => setMessage('Copied')).catch(() => setMessage('Copy unavailable; select the text manually.'));
  const rows = useMemo(() => original === null ? null : splitPreviewDiff(original, generated), [original, generated]);
  if (original === null) return <SourceViewer content={generated} compact={compact}/>;
  return <div className="fresh-source">
    {!compact && <div className="file-review-tools"><button type="button" className="btn" onClick={() => copy(original)}>Copy original</button><button type="button" className="btn" onClick={() => copy(generated)}>Copy generated</button><span role="status">{message}</span></div>}
    <div className="fresh-source-labels"><strong>Original — selected project</strong><strong>Generated — preview</strong></div>
    {rows ? <div className="fresh-diff-scroll" tabIndex={0} aria-label="Side-by-side source difference"><div className="fresh-diff-table">{rows.map((row, i) => <div className="fresh-diff-row" key={i}><DiffCell line={row.left} side="left"/><DiffCell line={row.right} side="right"/></div>)}</div></div> : <><p className="fresh-source-notice">Exact line diff is too large. Showing complete files.</p><div className="fresh-source-fallback"><pre tabIndex={0}>{original ?? ''}</pre><pre tabIndex={0}>{generated}</pre></div></>}
  </div>;
}
