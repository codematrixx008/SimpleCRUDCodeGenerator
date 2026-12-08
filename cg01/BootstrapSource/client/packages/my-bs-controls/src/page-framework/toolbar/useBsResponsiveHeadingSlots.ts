import { useCallback, useLayoutEffect, useState } from 'react';

/** Fit page toolbar commands on ONE line. The last (All Menu) is never hidden.
 *  We reserve room for the heading even as the browser gets narrower, then
 *  hide rightmost quick actions before the label or toolbar can wrap.
 */
export function useBsResponsiveHeadingSlots(totalQuickActions: number, menuSelector = '.heading-tools > .action-menu > .main-menu-button') {
  const [heading, setHeading] = useState<HTMLDivElement | null>(null);
  // A router may mount the heading after its data bootstrap finishes.
  // Follow the actual DOM node rather than observing only the controller's mount.
  const headingRef = useCallback((node: HTMLDivElement | null) => setHeading(node), []);
  const [quickSlots, setQuickSlots] = useState(0);
  useLayoutEffect(() => {
    if (!heading) return;
    const measure = () => {
      const total = heading.clientWidth;
      const headingReserve = Math.min(230, Math.max(85, total * .24));
      const menu = heading.querySelector(menuSelector) as HTMLElement | null;
      const menuWidth = Math.max(82, menu?.offsetWidth ?? 82);
      // 36px per icon plus the shared 4px toolbar gap. The grid divider
      // occupies only a few pixels; 8px guard space accounts for it.
      const space = Math.max(0, total - headingReserve - menuWidth - 28);
      setQuickSlots(previous => {
        const next = Math.max(0, Math.min(totalQuickActions, Math.floor(space / 40)));
        return previous === next ? previous : next;
      });
    };
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    observer?.observe(heading);
    window.addEventListener('resize', measure);
    measure();
    return () => { observer?.disconnect(); window.removeEventListener('resize', measure); };
  }, [heading, totalQuickActions, menuSelector]);
  return { headingRef, quickSlots };
}
