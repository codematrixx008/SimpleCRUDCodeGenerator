import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import DockPinButton from './DockPinButton';
import './reviewDockWorkspace.css';

interface ReviewPanel { id: string; label: string; content: ReactNode }
interface ReviewDockWorkspaceProps {
  storageKey: string;
  explorer: ReactNode;
  children: ReactNode;
  panels: ReviewPanel[];
  defaultBottomPinned?: boolean;
  attentionPanel?: string;
  attentionRevision?: number;
  explorerLabel?: string;
  focusMode?: boolean;
  outputLabel?: string;
}

/** Presentation only: hosts a file explorer, document area and tabbed output dock. */
export default function ReviewDockWorkspace({ storageKey, explorer, children, panels, defaultBottomPinned = true, attentionPanel, attentionRevision, explorerLabel = "Explorer", focusMode = false, outputLabel = "Output" }: ReviewDockWorkspaceProps) {
  const read = (suffix: string, fallback: number) => {
    try { const value = Number(localStorage.getItem(`${storageKey}:${suffix}`)); return Number.isFinite(value) && value > 0 ? value : fallback; } catch { return fallback; }
  };
  const [leftWidth, setLeftWidth] = useState(() => Math.max(16, Math.min(50, read('width', 22))));
  const [bottomHeight, setBottomHeight] = useState(() => Math.max(20, Math.min(65, read('height', 32))));
  const [leftPinPreference, setLeftPinned] = useState(() => read('leftPinned', 1) !== 2);
  const [bottomPinPreference, setBottomPinned] = useState(() => read('bottomPinned', defaultBottomPinned ? 1 : 2) !== 2);
  const leftPinned = !focusMode && leftPinPreference;
  const bottomPinned = !focusMode && bottomPinPreference;
  const [active, setActive] = useState(panels[0]?.id ?? '');
  const [flyout, setFlyout] = useState<'left' | 'bottom' | null>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const output = panels.find(panel => panel.id === active) ?? panels[0];
  const togglePin = (side: 'left' | 'bottom') => {
    if (focusMode) { setFlyout(null); return; }
    if (side === 'left') setLeftPinned(value => !value);
    else setBottomPinned(value => !value);
    setFlyout(null);
  };
  useEffect(() => { if (attentionPanel) { setActive(attentionPanel); setBottomPinned(true); setFlyout(null); } }, [attentionPanel, attentionRevision]);
  useEffect(() => { setFlyout(null); }, [focusMode]);
  // Auto-hide rails reveal their flyout without taking editor space. Mouse movement
  // away closes the flyout unless a keyboard/user focus is inside it.
  const leaveDock = (side: 'left' | 'bottom', related: EventTarget | null) => {
    const dock = workspace.current?.querySelector(`.review-dock-${side}`);
    const rail = workspace.current?.querySelector(`.review-rail-${side}`);
    if (related instanceof Node && (dock?.contains(related) || rail?.contains(related))) return;
    if (dock?.contains(document.activeElement)) return;
    setFlyout(value => value === side ? null : value);
  };
  const dismissFlyout = () => {
    if (!flyout) return;
    const rail = workspace.current?.querySelector<HTMLButtonElement>(`.review-rail-${flyout} button[aria-expanded="true"]`);
    rail?.focus();
    setFlyout(null);
  };
  const prefix = storageKey.replace(/[^a-z0-9-]/gi, '-');
  useEffect(() => {
    try { for (const [key, value] of Object.entries({ width: leftWidth, height: bottomHeight, leftPinned: leftPinPreference ? 1 : 2, bottomPinned: bottomPinPreference ? 1 : 2 })) localStorage.setItem(`${storageKey}:${key}`, String(value)); } catch { /* optional layout preferences */ }
  }, [storageKey, leftWidth, bottomHeight, leftPinPreference, bottomPinPreference]);
  useEffect(() => {
    if (!flyout) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!workspace.current?.querySelector(`.review-dock-${flyout}`)?.contains(target) && !workspace.current?.querySelector(`.review-rail-${flyout}`)?.contains(target)) setFlyout(null);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [flyout]);
  const tab = (panel: ReviewPanel) => <button type="button" key={panel.id} role="tab" id={`${prefix}-tab-${panel.id}`} aria-controls={`${prefix}-output`} aria-selected={output?.id === panel.id} tabIndex={output?.id === panel.id ? 0 : -1}
    title="Select output panel"
    className={'review-output-tab' + (output?.id === panel.id ? ' active' : '')} onClick={() => { setActive(panel.id); if (!bottomPinned) setFlyout('bottom'); }}
    onKeyDown={event => { const index = panels.indexOf(panel); const next = event.key === 'ArrowRight' ? (index + 1) % panels.length : event.key === 'ArrowLeft' ? (index + panels.length - 1) % panels.length : event.key === 'Home' ? 0 : event.key === 'End' ? panels.length - 1 : -1; if (next >= 0) { event.preventDefault(); setActive(panels[next].id); workspace.current?.querySelector<HTMLButtonElement>(`#${prefix}-tab-${panels[next].id}`)?.focus(); } }}>{panel.label}</button>;
  return <div ref={workspace} className={'review-dock-workspace' + (!leftPinned ? ' left-unpinned' : '') + (!bottomPinned ? ' bottom-unpinned' : '')}
    style={{ '--review-left-width': `${leftWidth}%`, '--review-bottom-height': `${bottomHeight}%` } as CSSProperties}
    onKeyDown={event => { if (event.key === 'Escape' && flyout) { event.stopPropagation(); dismissFlyout(); } }}>
    {!leftPinned && <div className="review-rail-left" onMouseLeave={event => leaveDock('left', event.relatedTarget)}><button type="button" aria-expanded={flyout === 'left'} title="Double-click to pin Files" onDoubleClick={() => togglePin('left')} onMouseEnter={() => setFlyout('left')} onClick={() => setFlyout('left')}>Files</button></div>}
    <section className={'review-dock-left' + (!leftPinned ? ' review-flyout' : '') + (flyout === 'left' ? ' open' : '')} aria-label="Files dock" onMouseLeave={event => { if (!leftPinned) leaveDock('left', event.relatedTarget); }}>
      <header className="review-dock-head" title="Double-click to pin or auto-hide this panel" onDoubleClick={event => { if (!(event.target as Element).closest('.dock-pin')) togglePin('left'); }}><strong>{explorerLabel}</strong>{!focusMode && <DockPinButton label="preview files" pinned={leftPinned} onToggle={() => togglePin('left')} />}</header>
      <div className="review-explorer-content">{explorer}</div>
    </section>
    {leftPinned && <div className="review-resizer-left" role="separator" aria-label="Preview explorer width" aria-orientation="vertical" aria-valuemin={16} aria-valuemax={50} aria-valuenow={leftWidth} tabIndex={0}
      onPointerDown={event => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId) && workspace.current) { const rect = workspace.current.getBoundingClientRect(); setLeftWidth(Math.max(16, Math.min(50, (event.clientX - rect.left) * 100 / rect.width))); } }}
      onKeyDown={event => { if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') { event.preventDefault(); setLeftWidth(value => Math.max(16, Math.min(50, value + (event.key === 'ArrowRight' ? 2 : -2)))); } }} />}
    <main className="review-dock-document">{children}</main>
    {bottomPinned && <div className="review-resizer-bottom" role="separator" aria-label="Output dock height" aria-orientation="horizontal" aria-valuemin={20} aria-valuemax={65} aria-valuenow={bottomHeight} tabIndex={0}
      onPointerDown={event => { if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId) && workspace.current) { const rect = workspace.current.getBoundingClientRect(); setBottomHeight(Math.max(20, Math.min(65, (rect.bottom - event.clientY) * 100 / rect.height))); } }}
      onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { event.preventDefault(); setBottomHeight(value => Math.max(20, Math.min(65, value + (event.key === 'ArrowUp' ? 5 : -5)))); } }} />}
    <section className={'review-dock-bottom' + (!bottomPinned ? ' review-flyout' : '') + (flyout === 'bottom' ? ' open' : '')} aria-label="Output dock" onMouseLeave={event => { if (!bottomPinned) leaveDock('bottom', event.relatedTarget); }}>
      <header className="review-dock-head" title="Double-click to pin or auto-hide this panel" onDoubleClick={event => { if (!(event.target as Element).closest('.dock-pin')) togglePin('bottom'); }}><div role="tablist" aria-label="Preview output panels">{panels.map(tab)}</div>{!focusMode && <DockPinButton label="preview output" pinned={bottomPinned} onToggle={() => togglePin('bottom')} />}</header>
      <div className="review-output-content" role="tabpanel" id={`${prefix}-output`} aria-labelledby={`${prefix}-tab-${output?.id}`} tabIndex={0}>{output?.content}</div>
    </section>
    {!bottomPinned && <div className="review-rail-bottom" onMouseLeave={event => leaveDock('bottom', event.relatedTarget)}><span>{outputLabel}</span>{panels.map(panel => <button type="button" key={panel.id} title="Double-click to pin this panel" onDoubleClick={() => { setActive(panel.id); togglePin('bottom'); }} aria-expanded={flyout === 'bottom' && output?.id === panel.id} onMouseEnter={() => { setActive(panel.id); setFlyout('bottom'); }} onClick={() => { setActive(panel.id); setFlyout('bottom'); }}>{panel.label}</button>)}</div>}
  </div>;
}
