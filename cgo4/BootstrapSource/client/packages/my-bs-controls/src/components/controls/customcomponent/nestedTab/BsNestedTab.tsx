import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { UITopButtonAction } from './topButtonsBar/topButtonBar.types';
import type { NestedTabKey, NestedTabNode } from './bsNestedTab.model';
import { useBsTabOverflow } from '../../../../navigation/useBsTabOverflow';
import '../../css/BsNestedTab.css';

export type NestedTabModel = NestedTabNode[];
export type TopbarHandle = { handleTopbarAction?: (action: UITopButtonAction) => void };
export type NestedTabApi = { emitTopbarAction: (action: UITopButtonAction) => void };
const defaultPickChild = (p: NestedTabNode): NestedTabKey | null => p.children?.find(c => !c.disabled)?.key ?? null;
export interface BsNestedTabProps {
  model: NestedTabModel;
  /** Controlled selection is a CHILD ID; parent is derived. */
  value?: NestedTabKey;
  defaultChildKey?: NestedTabKey;
  onChange?: (childKey: NestedTabKey, parentKey: NestedTabKey) => void;
  onBeforeChange?: (childKey: NestedTabKey, parentKey: NestedTabKey) => boolean | Promise<boolean>;
  onHoverChild?: (childKey: NestedTabKey, parentKey: NestedTabKey) => void;
  pickChildForParent?: (parent: NestedTabNode) => NestedTabKey | null;
  mode?: 'parent-child' | 'leaf-only';
  onCloseLeaf?: (childKey: NestedTabKey) => void;
  onNavigationError?: (error: unknown) => void;
  children?: (activeChildKey: NestedTabKey | null, activeParentKey: NestedTabKey | null,
    ctx: {setChildRef: (ref: TopbarHandle | null) => void}) => ReactNode;
}
/** Package-owned nested tabs. Does not import routes, pages, Redux, or application records. */
const BsNestedTab = forwardRef<NestedTabApi, BsNestedTabProps>(function BsNestedTab({
  model, value, defaultChildKey, onChange, onBeforeChange, onHoverChild,
  pickChildForParent = defaultPickChild,
  mode = 'parent-child', onCloseLeaf, onNavigationError, children,
}, ref) {
  const controlled = value !== undefined;
  const [inner, setInner] = useState<NestedTabKey | null>(defaultChildKey ?? null);
  const selected = controlled ? value ?? null : inner;
  const parent = model.find(p => p.children?.some(c => c.key === selected)) ?? null;
  const activeParent = parent ?? model.find(p => !p.disabled && p.children?.some(c => !c.disabled)) ?? null;
  const activeChild = parent ? selected : null;
  const childHandle = useRef<TopbarHandle | null>(null);
  const transitionPending = useRef(false);
  const parentTabs = model.map(p => `${String(p.key)}:${p.disabled}`).join('|');
  const childTabs = activeParent?.children?.map(c => `${String(c.key)}:${c.disabled}`).join('|');
  const parentScroll = useBsTabOverflow(parentTabs);
  const childScroll = useBsTabOverflow(childTabs);
  useImperativeHandle(ref, () => ({ emitTopbarAction(action) { childHandle.current?.handleTopbarAction?.(action); } }), []);
  useEffect(() => {
    if (controlled || selected != null) return;
    const first = model.find(p => !p.disabled && p.children?.some(c => !c.disabled));
    if (first) setInner(pickChildForParent(first));
  }, [controlled, model, selected, pickChildForParent]);
  async function change(childKey: NestedTabKey, parentKey: NestedTabKey) {
    if (transitionPending.current || (activeChild === childKey && activeParent?.key === parentKey)) return;
    transitionPending.current = true;
    try {
      if (onBeforeChange && await onBeforeChange(childKey, parentKey) === false) return;
      if (!controlled) setInner(childKey);
      onChange?.(childKey, parentKey);
    } catch (error) { onNavigationError?.(error); } finally { transitionPending.current = false; }
  }
  const parentItems = model.filter(p => !p.disabled);
  const childItems = activeParent?.children?.filter(c => !c.disabled) ?? [];
  const arrow = (scroll: ReturnType<typeof useBsTabOverflow>, name: string) => scroll.position.overflow ? <>
    <button type="button" className="bsnt-left-arrow" aria-label={`Scroll ${name} left`}
      title="Scroll tabs left" disabled={!scroll.position.left} onClick={() => scroll.shift(-1)}>‹</button>
    <button type="button" className="bsnt-right-arrow" aria-label={`Scroll ${name} right`}
      title="Scroll tabs right" disabled={!scroll.position.right} onClick={() => scroll.shift(1)}>›</button>
  </> : null;
  const row = (items: NestedTabNode[], kind: 'parent' | 'child', scroll: ReturnType<typeof useBsTabOverflow>) =>
    <div className={`bsnt-${kind}-row`}>
      <div className="bsnt-scroll-wrap" ref={scroll.rootRef}>
        <div className="bsnt-tabs" ref={scroll.viewportRef} role="tablist"
          aria-label={`${kind} tabs`} onScroll={scroll.measure}>
          {items.map(item => {
            const isActive = kind === 'parent' ? activeParent?.key === item.key : activeChild === item.key;
            return <button type="button" role="tab" aria-selected={isActive} key={String(item.key)}
              className={`bsnt-tab-btn ${isActive ? 'active' : ''}`} title={item.text}
              onMouseEnter={kind === 'child' && activeParent ? () => onHoverChild?.(item.key, activeParent.key) : undefined}
              onClick={() => { if (kind === 'parent') {
                const next = pickChildForParent(item); if (next != null) void change(next, item.key);
              } else if (activeParent) void change(item.key, activeParent.key); }}>
              <span className="bsnt-label">{item.text}</span>
            </button>;
          })}
        </div>
        {arrow(scroll, kind)}
      </div>
    </div>;
  return <div className="bsnt-root" data-tab-mode={mode}>
    {mode !== 'leaf-only' && row(parentItems, 'parent', parentScroll)}
    {activeParent && childItems.length > 0 && <div className="bsnt-child-container">
      {row(childItems, 'child', childScroll)}
      {mode === 'leaf-only' && onCloseLeaf && childItems.filter(c => c.closable)
        .map(c => <button key={String(c.key)} type="button" className="bsnt-close-leaf"
          aria-label={`Close ${c.text}`} onClick={() => onCloseLeaf(c.key)}>×</button>)}
    </div>}
    <div className="bsnt-content">{children?.(activeChild, activeParent?.key ?? null,
      {setChildRef: next => {childHandle.current = next;}})}</div>
  </div>;
});
export default BsNestedTab;
