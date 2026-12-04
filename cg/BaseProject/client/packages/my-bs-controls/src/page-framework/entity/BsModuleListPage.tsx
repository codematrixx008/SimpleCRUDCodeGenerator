import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import './BsModuleListPage.css';
export interface BsListStateBinding<TState> {
  /** Optional fully controlled state takes precedence over saved state. */
  state?: TState;
  savedState?: TState | null;
  initialize: (saved?: TState) => TState;
  onChange?: (state: TState) => void;
}
export interface BsListGridView<TState> {
  height: number | undefined;
  state: TState | undefined;
  defaultState: TState | undefined;
  onStateChange: ((state: TState) => void) | undefined;
}
interface BsListViewportProps {
  toolbar?: ReactNode;
  fillViewport?: boolean;
  className?: string;
  initialHeight?: number;
}
type BsSimpleListProps = BsListViewportProps & {
  binding?: never;
  renderGrid: (height: number | undefined) => ReactNode;
};
export type BsManagedListProps<TState> = BsListViewportProps & {
  binding: BsListStateBinding<TState>;
  renderGrid: (view: BsListGridView<TState>) => ReactNode;
};
/** Engine-neutral state/viewport boundary. Query loading and selection remain in the injected grid. */
export function BsModuleListPage<TState>(props: BsManagedListProps<TState>): ReactNode;
export function BsModuleListPage(props: BsSimpleListProps): ReactNode;
export function BsModuleListPage<TState = never>(props: BsSimpleListProps | BsManagedListProps<TState>) {
  const { toolbar, fillViewport = true, className = 'directory-card', initialHeight = 460 } = props;
  const ref = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(initialHeight);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!fillViewport || !node || typeof ResizeObserver === 'undefined') return;
    const update = (value: number) => {
      if (!Number.isFinite(value) || value <= 0) return;
      const next = Math.max(135, Math.round(value));
      setHeight(previous => previous === next ? previous : next);
    };
    update(node.getBoundingClientRect().height);
    const observer = new ResizeObserver(entries => {
      const item = entries.find(entry => entry.target === node);
      if (item) update(item.contentRect.height);
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [fillViewport]);
  const gridHeight = fillViewport ? height : undefined;
  return <div className={`bs-entity-list-page bs-entity-list-page--${fillViewport ? 'fill' : 'auto'} ${className}`} ref={ref}>{toolbar}{props.binding
    ? <BsManagedListGrid binding={props.binding} renderGrid={props.renderGrid} height={gridHeight} />
    : props.renderGrid(gridHeight)}</div>;
}


function BsManagedListGrid<TState>({ binding, renderGrid, height }: {
  binding: BsListStateBinding<TState>;
  renderGrid: (view: BsListGridView<TState>) => ReactNode;
  height: number | undefined;
}) {
  const { initialize, savedState, state, onChange } = binding;
  const initial = useMemo(() => initialize(savedState ?? undefined), [initialize, savedState]);
  useLayoutEffect(() => {
    if (onChange && savedState == null && state === undefined) onChange(initial);
  }, [onChange, savedState, state, initial]);
  return <>{renderGrid({ height, state: state ?? (onChange ? initial : undefined),
    defaultState: savedState ?? undefined, onStateChange: onChange })}</>;
}
