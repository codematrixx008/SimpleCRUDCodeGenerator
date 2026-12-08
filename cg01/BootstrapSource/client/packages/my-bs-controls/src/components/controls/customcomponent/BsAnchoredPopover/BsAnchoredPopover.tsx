import { useBsMessages } from '../../../../localization/BsMessagesProvider';
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { autoUpdate, flip, shift, offset, useFloating, useDismiss, useInteractions, FloatingFocusManager, FloatingPortal } from '@floating-ui/react';
import { X } from 'lucide-react';
import type { BsAnchoredPopoverProps } from './types';
import './BsAnchoredPopover.css';

/** Independent controlled shell. Content, data and requests belong to its caller. */
export function BsAnchoredPopover(props: BsAnchoredPopoverProps) {
  const { open, anchorEl } = props;
  const closeCallback = useRef(props.onClose);
  closeCallback.current = props.onClose;
  const closeRequested = useRef(false);
  useLayoutEffect(() => { closeRequested.current = false; }, [open, anchorEl]);
  const onClose = useCallback(() => {
    if (closeRequested.current) return;
    closeRequested.current = true;
    closeCallback.current();
  }, []);
  const uiText = useBsMessages();
  const id = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [theme, setTheme] = useState<CSSProperties>({});
  const themeKey = useRef('');
  const { refs, floatingStyles, context } = useFloating({
    open, onOpenChange: next => { if (!next) onClose(); },
    placement: props.placement ?? 'bottom-start', strategy: 'fixed',
    middleware: [offset(6), flip({ padding: 8 }), shift({ padding: 8 })],
    whileElementsMounted: autoUpdate,
  });
  const dismiss = useDismiss(context, { outsidePress: props.closeOnOutsidePress !== false, escapeKey: props.closeOnEscape !== false });
  const { getFloatingProps } = useInteractions([dismiss]);
  useLayoutEffect(() => { refs.setReference(anchorEl); }, [anchorEl, refs.setReference]);
  useLayoutEffect(() => {
    if (!open || !anchorEl) return;
    anchorEl.setAttribute('aria-expanded', 'true'); anchorEl.setAttribute('aria-controls', id);
    return () => { anchorEl.setAttribute('aria-expanded', 'false'); anchorEl.removeAttribute('aria-controls'); };
  }, [open, anchorEl, id]);
  useEffect(() => {
    if (!open || !anchorEl) return;
    const check = () => {
      const computed = getComputedStyle(anchorEl);
      const values = ['panel', 'text', 'muted', 'border', 'subtle', 'primary'].map(key => [key, computed.getPropertyValue(`--edg-${key}`).trim()]);
      const presentation = ['font-family', 'font-size'].map(key => [key, computed.getPropertyValue(key).trim()]);
      const variables = Array.from(computed).filter(key => key.startsWith('--bs-') || key.startsWith('--edg-')).map(key => [key, computed.getPropertyValue(key).trim()]);
      const next = JSON.stringify([values, presentation, variables]);
      if (next !== themeKey.current) {
        themeKey.current = next;
        setTheme(Object.fromEntries([...variables,
          ...presentation.map(([key, value]) => [key.replace(/-([a-z])/g, (_, letter) => letter.toUpperCase()), value]),
          ...values.filter(([, value]) => value).map(([key, value]) => [`--bs-preview-${key}`, value])]) as CSSProperties);
      }
      const rect = anchorEl.getBoundingClientRect();
      if (!anchorEl.isConnected || anchorEl.closest('[hidden], [aria-hidden="true"]') || !anchorEl.getClientRects().length || rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) onClose();
    };
    const observer = new MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'style', 'class'] });
    const onScroll = (event: Event) => { if (!(event.target instanceof Node) || !refs.floating.current?.contains(event.target)) onClose(); };
    window.addEventListener('scroll', onScroll, true); check();
    return () => { observer.disconnect(); window.removeEventListener('scroll', onScroll, true); };
  }, [open, anchorEl, onClose, refs.floating]);
  if (!open || !anchorEl) return null;
  return <FloatingPortal><FloatingFocusManager context={context} modal={false}
    initialFocus={props.focusOnOpen === false ? -1 : props.initialFocusRef ?? (props.showCloseButton !== false ? closeRef : containerRef)}
    returnFocus={props.returnFocus ?? props.focusOnOpen !== false} closeOnFocusOut={false}>
    <div ref={node => { refs.setFloating(node); containerRef.current = node; }}
      style={{ ...theme, ...floatingStyles, width: props.width, maxWidth: 'calc(100vw - 16px)', maxHeight: props.maxHeight, ...props.style }}
      {...getFloatingProps()} id={id} role="dialog" aria-modal="false"
      aria-label={props.ariaLabel} aria-labelledby={props.labelledBy}
      tabIndex={-1} className={`bs-anchored-popover${props.className ? ` ${props.className}` : ''}`}
      onPointerEnter={props.onPointerEnter} onPointerLeave={props.onPointerLeave}>
      {props.showCloseButton !== false && <button ref={closeRef} type="button" className="bs-anchored-popover-close" aria-label={uiText('ClosePopup', 'Close popup')} onClick={onClose}><X size={16} aria-hidden="true" /></button>}
      {props.children}
    </div>
  </FloatingFocusManager></FloatingPortal>;
}
