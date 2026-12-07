import { useState } from 'react';
import './fileReview.css';
export default function SourceViewer({ content, compact = false }: { content: string | null; compact?: boolean }) {
  const [message, setMessage] = useState('');
  if (content === null) return <p className="fresh-source-notice">No text source available.</p>;
  const lines = content.length > 500000 ? null : content.replace(/\r\n/g, '\n').split('\n');
  return <div className="fresh-source">{!compact && <div className="file-review-tools"><button type="button" className="btn" onClick={() => void Promise.resolve().then(() => navigator.clipboard.writeText(content)).then(() => setMessage('Copied')).catch(() => setMessage('Copy unavailable; select the text manually.'))}>Copy source</button><span role="status">{message}</span></div>}
    {!lines || lines.length > 10000 ? <pre className="fresh-full-source" tabIndex={0}>{content}</pre> : <div className="fresh-diff-scroll" tabIndex={0} aria-label="Source code">{lines.map((line,i) => <div className="file-review-line" key={i}><span className="fresh-line-number" aria-hidden="true">{i+1}</span><code>{line || ' '}</code></div>)}</div>}</div>;
}
