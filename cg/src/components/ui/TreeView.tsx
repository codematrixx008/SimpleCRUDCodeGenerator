import { useRef, type DragEvent, type ReactNode, type MouseEvent } from 'react';
import { Icon, type IconName } from './icons';
import './TreeView.css';

export interface TreeItem {
  id: string;
  label: string;
  title?: string;
  searchText?: string;
  icon?: IconName;
  iconClassName?: string;
  children?: TreeItem[];
  expanded?: boolean;
  selected?: boolean;
  active?: boolean;
  disabled?: boolean;
  draggable?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  onSelect?: () => void;
  onToggle?: () => void;
  onDragStart?: (event: DragEvent<HTMLElement>) => void;
  onContextMenu?: (event: Pick<MouseEvent<HTMLElement>, 'preventDefault'|'stopPropagation'|'clientX'|'clientY'>) => void;
}

interface TreeViewProps {
  items: TreeItem[];
  label: string;
  query?: string;
  className?: string;
  defaultExpanded?: boolean;
}

function filterItems(items: TreeItem[], query: string): TreeItem[] {
  if (!query) return items;
  return items.flatMap((item) => {
    if ((item.searchText ?? item.label).toLowerCase().includes(query)) return [item];
    const children = filterItems(item.children ?? [], query);
    return children.length ? [{ ...item, children }] : [];
  });
}

export function TreeNodeIcon({ name, className = '' }: { name?: IconName; className?: string }) {
  return name ? <span className={`tree-view-icon ${className}`} aria-hidden="true"><Icon name={name} /></span> : null;
}

export function TreeNode({ item, depth, query, defaultExpanded, focusRow }: {
  item: TreeItem;
  depth: number;
  query: boolean;
  defaultExpanded: boolean;
  focusRow: (current: HTMLElement, direction: string) => void;
}) {
  const hasChildren = !!item.children?.length;
  const open = query ? true : (item.expanded ?? defaultExpanded);
  const toggle = () => item.onToggle?.();
  return <div className="tree-view-node">
    <div
      role="treeitem"
      tabIndex={0}
      aria-level={depth + 1}
      aria-selected={!!(item.selected || item.active)}
      aria-expanded={hasChildren ? open : undefined}
      aria-disabled={item.disabled || undefined}
      className={`tree-view-row${item.selected ? ' selected' : ''}${item.active ? ' active' : ''}${item.disabled ? ' disabled' : ''}`}
      style={{ paddingInlineStart: `${4 + depth * 16}px` }}
      title={item.title ?? item.label}
      draggable={item.draggable && !item.disabled}
      onDragStart={item.onDragStart}
      onContextMenu={item.onContextMenu}
      onClick={() => { if (item.disabled) return; if (item.onSelect) item.onSelect(); else if (hasChildren) toggle(); }}
      onKeyDown={(event) => {
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
          event.preventDefault(); focusRow(event.currentTarget, event.key); return;
        }
        if (event.key === 'ArrowRight' && hasChildren) { event.preventDefault(); if (!open) toggle(); else focusRow(event.currentTarget, 'ArrowDown'); }
        if (event.key === 'ArrowLeft' && hasChildren && open) { event.preventDefault(); toggle(); }
        if ((event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) && item.onContextMenu) {
          event.preventDefault(); const r = event.currentTarget.getBoundingClientRect(); item.onContextMenu({preventDefault:()=>{},stopPropagation:()=>{},clientX:r.left,clientY:r.bottom}); return;
        }
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); if (!item.disabled) { if (item.onSelect) item.onSelect(); else if (hasChildren) toggle(); } }
      }}
    >
      <span className={`tree-view-chevron${hasChildren ? ' expandable' : ''}${open ? ' open' : ''}`} aria-hidden="true" onClick={event=>{ if(hasChildren){event.stopPropagation(); if(!item.disabled)toggle();} }}>{hasChildren ? <Icon name="chevron" /> : null}</span>
      {item.leading}
      <TreeNodeIcon name={item.icon} className={item.iconClassName} />
      <span className="tree-view-label">{item.label}</span>
      {item.trailing && <span className="tree-view-trailing" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>{item.trailing}</span>}
    </div>
    {hasChildren && open && <div role="group">{item.children!.map((child) => <TreeNode key={child.id} item={child} depth={depth + 1} query={query} defaultExpanded={defaultExpanded} focusRow={focusRow} />)}</div>}
  </div>;
}

export default function TreeView({ items, label, query = '', className = '', defaultExpanded = false }: TreeViewProps) {
  const treeRef = useRef<HTMLDivElement>(null);
  const search = query.trim().toLowerCase();
  const visible = filterItems(items, search);
  const focusRow = (current: HTMLElement, direction: string) => {
    const rows = [...(treeRef.current?.querySelectorAll<HTMLElement>('[role="treeitem"]') ?? [])];
    const index = rows.indexOf(current);
    const next = direction === 'Home' ? 0 : direction === 'End' ? rows.length - 1 : index + (direction === 'ArrowUp' ? -1 : 1);
    rows[Math.max(0, Math.min(rows.length - 1, next))]?.focus();
  };
  return <div ref={treeRef} role="tree" aria-label={label} className={`tree-view ${className}`}>{visible.map((item) => <TreeNode key={item.id} item={item} depth={0} query={!!search} defaultExpanded={defaultExpanded} focusRow={focusRow} />)}</div>;
}
