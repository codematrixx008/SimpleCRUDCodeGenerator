import { useState } from 'react';
import type { ReactNode } from 'react';
import './fileReview.css';
export default function FileReviewWorkspace({ explorer, children }: { explorer: ReactNode; children: ReactNode }) {
  const [width, setWidth] = useState(29);
  const [maximized, setMaximized] = useState(false);
  return <div className={`file-review-workspace${maximized ? ' file-review-maximized' : ''}`}>
    <div className="file-review-tools"><label>Explorer width <input aria-label="Explorer width" type="range" min={20} max={55} value={width} onChange={e => setWidth(Number(e.target.value))}/></label><button type="button" className="btn" onClick={() => setMaximized(v => !v)}>{maximized ? 'Restore' : 'Maximize'}</button></div>
    <div className="fresh-split" style={{gridTemplateColumns:`minmax(180px, ${width}%) minmax(0, 1fr)`}}>{explorer}{children}</div>
  </div>;
}
