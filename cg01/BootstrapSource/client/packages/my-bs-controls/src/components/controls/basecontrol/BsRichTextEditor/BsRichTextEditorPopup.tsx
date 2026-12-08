import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

/** A local, portal-based surface: stays visible in clipped forms and opens above bottom toolbars. */
export function BsRichTextEditorPopup({ anchor, close, children, label, navKey, bottom = true, wide = false, beforeClose, title, hidden = false }: {
  anchor: HTMLElement; close: () => void; children: ReactNode; label: string; title?: string; navKey?: string; bottom?: boolean; wide?: boolean; beforeClose?: () => boolean; hidden?: boolean;
}) {
  const uiText = useBsMessages();
  const ref = useRef<HTMLDivElement>(null);
  const requestClose = useCallback((restore = false) => {
    if (ref.current?.hidden) return;
    if (beforeClose && !beforeClose()) return;
    close();
    if (restore && anchor.isConnected && !anchor.closest('[hidden]')) {
      const target = anchor.tabIndex >= 0 ? anchor : anchor.querySelector<HTMLElement>('button:not(:disabled), [tabindex="0"]');
      target?.focus();
    }
  }, [anchor, beforeClose, close]);
  const [geometry, setGeometry] = useState({ top: 0, left: 0, width: 280, direction: 'up' });
  useLayoutEffect(() => {
    if (hidden) return;
    function place() {
      if (!anchor.isConnected) return;
      const r = anchor.getBoundingClientRect();
      const width = Math.min(wide ? 380 : 280, Math.max(180, window.innerWidth - 16));
      const popupHeight = Math.min(ref.current?.offsetHeight ?? 300, Math.max(120, window.innerHeight - 16));
      const freeAbove = r.top - 8, freeBelow = window.innerHeight - r.bottom - 8;
      const up = bottom ? freeAbove >= Math.min(popupHeight, 160) || freeAbove >= freeBelow
        : freeBelow < Math.min(popupHeight, 160) && freeAbove > freeBelow;
      setGeometry({
        top: Math.max(8, Math.min(window.innerHeight - popupHeight - 8, up ? r.top - popupHeight - 6 : r.bottom + 6)),
        left: Math.max(8, Math.min(window.innerWidth - width - 8, r.left)), width, direction: up ? 'up' : 'down',
      });
    }
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    const observer = new ResizeObserver(place);
    if (ref.current) observer.observe(ref.current);
    return () => { observer.disconnect(); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [anchor, bottom, wide, hidden]);
  useEffect(() => {
    if (hidden) return;
    if (label.startsWith('menu ') || label.startsWith('picker ')) {
      ref.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus();
    }
  }, [navKey, label, hidden]);
  useEffect(() => {
    if (hidden) return;
    function outside(event: Event) {
      const target = event.target;
      if (!(target instanceof Node) || ref.current?.contains(target) || anchor.contains(target)) return;
      requestClose();
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [anchor, requestClose, label, hidden]);
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (hidden) return;
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); requestClose(true); return; }
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.target instanceof HTMLSelectElement) return;
    const actions = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []);
    if (!actions.length) return;
    const index = actions.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? actions.length - 1 :
      (index + (event.key === 'ArrowDown' ? 1 : -1) + actions.length) % actions.length;
    actions[next]?.focus();
  }
  return createPortal(<div ref={ref} className="bs-rte-popover" data-direction={geometry.direction} hidden={hidden}
    role="dialog" aria-modal="false" aria-label={title ?? label} onKeyDown={onKeyDown}
    style={{ position: 'fixed', top: geometry.top, left: geometry.left, width: geometry.width, zIndex: 2000 }}>
    <div className="bs-rte-popup-header">
      <span>{title ?? label.replace(/^(panel|picker|menu) /, '')}</span>
      <button type="button" className="bs-rte-popup-close" aria-label="Close popup" title={uiText("Close", "Close")}
        onClick={() => requestClose(true)}><X size={16} aria-hidden="true" /></button>
    </div>
    <div className="bs-rte-popup-body">{children}</div>
  </div>, document.body);
}

