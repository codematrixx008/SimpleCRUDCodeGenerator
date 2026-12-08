import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { BsAnchoredPopover } from 'my-bs-controls/popover';
import { PreviewContext } from './PreviewProvider';
import type { PreviewPort, PreviewRegistry, PreviewSelection } from './types';

/** Optional single-popup app host. Registry code and content own their data. */
export function PreviewHost({ children, registry, onPopupPointerEnter, onPopupPointerLeave, onDismiss }: { children: ReactNode; registry: PreviewRegistry; onPopupPointerEnter?: () => void; onPopupPointerLeave?: () => void; onDismiss?: () => void }) {
  const [selection, setSelection] = useState<PreviewSelection | null>(null);
  const close = useCallback(() => { onDismiss?.(); setSelection(null); }, [onDismiss]);
  const open = useCallback(<T,>(candidate: PreviewSelection<T>) => {
    if (!Object.hasOwn(registry, candidate.key) || !candidate.anchorEl.isConnected) return false;
    setSelection(candidate as PreviewSelection); return true;
  }, [registry]);
  const closeSource = useCallback((source: string) => setSelection(old => old?.source === source ? null : old), []);
  const port = useMemo<PreviewPort>(() => ({ open, close, closeSource }), [open, close, closeSource]);
  useEffect(() => {
    if (!selection) return;
    const onHidden = () => { if (document.visibilityState === 'hidden') close(); };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [selection, close]);
  const definition = selection && Object.hasOwn(registry, selection.key) ? registry[selection.key] : null;
  const Content = definition?.Content;
  return <PreviewContext.Provider value={port}>{children}
    {selection && definition && Content && <BsAnchoredPopover key={selection.identity} open
      anchorEl={selection.anchorEl} onClose={close} ariaLabel={definition.ariaLabel}
      width={definition.width} className={definition.className} showCloseButton={false} focusOnOpen={selection.mode !== 'hover'}
      onPointerEnter={onPopupPointerEnter} onPointerLeave={onPopupPointerLeave}>
      <Content context={selection.context as never} close={close} />
    </BsAnchoredPopover>}
  </PreviewContext.Provider>;
}
