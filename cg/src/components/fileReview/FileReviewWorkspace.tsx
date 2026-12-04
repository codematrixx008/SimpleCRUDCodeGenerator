import { useRef, useState } from 'react';
import type { ReactNode } from 'react';
import './fileReview.css';

export default function FileReviewWorkspace({ explorer, children, allowMaximize = true }: { explorer: ReactNode; children: ReactNode; allowMaximize?: boolean }) {
  const [width, setWidth] = useState(29);
  const [maximized, setMaximized] = useState(false);
  const split = useRef<HTMLDivElement>(null);
  const resize = (value: number) => setWidth(Math.max(20, Math.min(55, Math.round(value))));
  return <div className={`file-review-workspace${maximized ? ' file-review-maximized' : ''}`}>
    {allowMaximize && <div className="file-review-tools"><button type="button" className="btn" onClick={() => setMaximized(v => !v)}>{maximized ? 'Restore' : 'Maximize'}</button></div>}
    <div ref={split} className="fresh-split" style={{gridTemplateColumns:`minmax(180px, ${width}%) 5px minmax(0, 1fr)`}}>
      {explorer}
      <div className="file-review-splitter" role="separator" tabIndex={0} aria-label="Explorer width" aria-orientation="vertical" aria-valuemin={20} aria-valuemax={55} aria-valuenow={width}
        title="Drag to resize the file explorer"
        onPointerDown={event => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
        onPointerMove={event => { if (!event.currentTarget.hasPointerCapture(event.pointerId) || !split.current) return; const rect = split.current.getBoundingClientRect(); if (rect.width > 0) resize((event.clientX - rect.left) * 100 / rect.width); }}
        onKeyDown={event => { if (event.key === 'ArrowLeft') resize(width - 2); else if (event.key === 'ArrowRight') resize(width + 2); else if (event.key === 'Home') resize(20); else if (event.key === 'End') resize(55); else return; event.preventDefault(); }}/>
      {children}
    </div>
  </div>;
}
