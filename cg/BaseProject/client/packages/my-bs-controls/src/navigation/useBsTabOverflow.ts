import { useCallback, useLayoutEffect, useRef, useState, type ReactNode } from 'react';

/** Reused by tab strips and BsNestedTab; arrows scroll only their own viewport. */
export function useBsTabOverflow(content: ReactNode) {
  const rootRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef<HTMLElement | null>(null);
  const layoutRef = useRef('');
  const [position, setPosition] = useState({ overflow: false, left: false, right: false });
  const measure = useCallback(() => {
    const root = rootRef.current;
    const viewport = viewportRef.current;
    if (!root || !viewport) return;
    // scrollWidth includes empty viewport space; compare against the unreserved root.
    const overflow = viewport.scrollWidth > root.clientWidth + 1;
    if (!overflow && viewport.scrollLeft) viewport.scrollLeft = 0;
    const last = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    const next = { overflow, left: overflow && viewport.scrollLeft > 1,
      right: overflow && viewport.scrollLeft < last - 1 };
    setPosition(previous => previous.overflow === next.overflow && previous.left === next.left && previous.right === next.right ? previous : next);
  }, []);
  const reconcile = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const active = viewport.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    const layout = `${viewport.clientWidth}:${viewport.scrollWidth}:${active?.offsetLeft ?? 0}:${active?.offsetWidth ?? 0}`;
    if (active !== activeRef.current || layout !== layoutRef.current) {
      activeRef.current = active;
      layoutRef.current = layout;
      if (active) {
        const bounds = viewport.getBoundingClientRect();
        const tab = active.getBoundingClientRect();
        if (tab.left < bounds.left) viewport.scrollLeft += tab.left - bounds.left;
        else if (tab.right > bounds.right) viewport.scrollLeft += tab.right - bounds.right;
      }
    }
    measure();
  }, [measure]);
  // Check committed active selection every render, including controlled tab changes.
  useLayoutEffect(reconcile);
  useLayoutEffect(() => {
    const root = rootRef.current;
    const viewport = viewportRef.current;
    if (!root || !viewport) return;
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reconcile);
    observer?.observe(root);
    observer?.observe(viewport);
    for (const child of viewport.children) observer?.observe(child);
    window.addEventListener('resize', reconcile);
    return () => { observer?.disconnect(); window.removeEventListener('resize', reconcile); };
  }, [content, reconcile]);
  const shift = (direction: -1 | 1) => {
    const viewport = viewportRef.current;
    if (viewport) viewport.scrollBy({ left: direction * Math.max(110, Math.round(viewport.clientWidth * .65)),
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  return { rootRef, viewportRef, position, measure, shift };
}
