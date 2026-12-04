import { useEffect } from 'react';
import { autoUpdate, flip, hide, offset, shift, size, useDismiss, useFloating, useInteractions } from '@floating-ui/react';

interface BsOptionPopupGeometry {
  matchAnchorWidth?: boolean;
  maxHeight?: number;
  /** Ordinary combobox retains its existing pointer/keyboard dismissal owner. */
  dismiss?: boolean;
}

/** Shared viewport-aware positioning for anchored option lists and tables. */
export function useBsOptionPopup(open: boolean, onClose: () => void, customWidth?: number, geometry: BsOptionPopupGeometry = {}) {
  const { matchAnchorWidth = false, maxHeight = customWidth === undefined ? 300 : 520, dismiss: dismissEnabled = true } = geometry;
  const popup = useFloating({
    open,
    onOpenChange: next => { if (!next) onClose(); },
    placement: 'bottom-start', strategy: 'fixed',
    middleware: [
      offset(4),
      flip({ padding: 8 }),
      shift({ padding: 8 }),
      size({
        padding: 8,
        apply({ availableWidth, availableHeight, rects, elements }) {
          const requestedWidth = matchAnchorWidth ? rects.reference.width : Math.max(customWidth ?? 320, rects.reference.width);
          Object.assign(elements.floating.style, {
            width: `${Math.min(requestedWidth, Math.max(0, availableWidth))}px`,
            maxHeight: `${Math.max(0, Math.min(maxHeight, availableHeight))}px`,
          });
        },
      }),
      hide({ strategy: 'referenceHidden' }),
    ],
    // Floating UI observes ancestor scrolling, element resize and layout shifts.
    whileElementsMounted: autoUpdate,
  });
  const referenceHidden = popup.middlewareData.hide?.referenceHidden;
  useEffect(() => {
    if (open && popup.isPositioned && referenceHidden) onClose();
  }, [open, popup.isPositioned, referenceHidden, onClose]);
  // A kept-mounted tab can be hidden without unmounting the reference.
  useEffect(() => {
    const anchor = popup.refs.domReference.current;
    if (!open || !(anchor instanceof HTMLElement)) return;
    const verify = () => {
      const visibility = getComputedStyle(anchor).visibility;
      if (!anchor.isConnected || !anchor.getClientRects().length || anchor.closest('[hidden], [inert], [aria-hidden="true"]') || visibility === 'hidden' || visibility === 'collapse') onClose();
    };
    verify();
    const observer = new MutationObserver(verify);
    for (let node: HTMLElement | null = anchor; node; node = node.parentElement) {
      observer.observe(node, { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'inert', 'aria-hidden'] });
    }
    return () => observer.disconnect();
  }, [open, popup.refs.domReference, onClose]);
  const dismiss = useDismiss(popup.context, { enabled: dismissEnabled });
  const { getFloatingProps } = useInteractions([dismiss]);
  return { ...popup, getFloatingProps };
}
