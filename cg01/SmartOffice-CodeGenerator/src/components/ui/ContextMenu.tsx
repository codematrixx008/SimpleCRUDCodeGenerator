import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ContextMenuState, MenuItem } from '../../types/ui';

interface ContextMenuProps {
  menu: ContextMenuState | null;
  items: MenuItem[];
  onClose: () => void;
}

/* draw.io-style right-click menu. */
export default function ContextMenu({ menu, items, onClose }: ContextMenuProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: -9999, top: -9999 });

  useLayoutEffect(() => {
    if (!menu) return;
    const el = ref.current;
    if (!el) return;
    const bounds = el.getBoundingClientRect();
    const pad = 6;
    let left = menu.x;
    let top = menu.y;
    if (left + bounds.width + pad > window.innerWidth) {
      left = Math.max(pad, window.innerWidth - bounds.width - pad);
    }
    if (top + bounds.height + pad > window.innerHeight) {
      top = Math.max(pad, window.innerHeight - bounds.height - pad);
    }
    const scale = el.currentCSSZoom ?? 1;
    left /= scale;
    top /= scale;
    setPos((prev) => (prev.left === left && prev.top === top ? prev : { left, top }));
  }, [menu, items]);

  useEffect(() => {
    if (!menu) return undefined;
    const onPointerDown = (e: PointerEvent) => {
      if (ref.current && ref.current.contains(e.target as Node)) return;
      onClose();
    };
    const onScroll = (event: Event) => {
      if (event.target === ref.current) return;
      onClose();
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    window.addEventListener('resize', onScroll);
    window.addEventListener('scroll', onScroll, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
      window.removeEventListener('resize', onScroll);
      window.removeEventListener('scroll', onScroll, true);
    };
  }, [menu, onClose]);

  if (!menu) return null;

  return (
    <div
      ref={ref}
      className="ctx-menu"
      style={{ left: pos.left, top: pos.top }}
      role="menu"
      onContextMenu={(e) => e.preventDefault()}
    >
      {items.map((item, i) =>
        item.separator ? (
          <div key={`sep-${i}`} className="ctx-sep" />
        ) : (
          <button
            key={item.label + i}
            className={'ctx-item' + (item.danger ? ' danger' : '')}
            role="menuitem"
            disabled={item.disabled}
            onClick={() => {
              onClose();
              item.onClick();
            }}
          >
            <span>{item.label}</span>
            {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
          </button>
        )
      )}
    </div>
  );
}
