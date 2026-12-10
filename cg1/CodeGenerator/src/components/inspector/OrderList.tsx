import { useEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import { sortByIndex } from '../../model';
import type { EditorApi } from '../../types/ui';
import { Panel } from './shared';

interface OrderItem {
  id: string;
  name: string;
  index?: number;
  checked?: boolean;
}

interface OrderListProps {
  title: string;
  items: OrderItem[];
  activeId?: string | null;
  onSelect?: (id: string) => void;
  onPickedChange?: (ids: string[]) => void;
  onToggle?: (id: string, checked: boolean) => void;
  api: Pick<EditorApi, 'moveIndex'> &
    Partial<Pick<EditorApi, 'setIndex' | 'moveIndexMany'>>;
  emptyText: string;
  addLabel: string;
  onAdd?: () => void;
  /** Show a checkbox instead of the index and move the arrows into the header. */
  headerActions?: boolean;
}

/**
 * Reorderable sibling list. Drag a row onto another row to move it there.
 * With `headerActions` the rows carry checkboxes and the up/down arrows live
 * in the header, acting on the selected row(s) — Ctrl/⌘-click to multi-select.
 */
export default function OrderList({
  title,
  items,
  activeId,
  onSelect,
  onPickedChange,
  onToggle,
  api,
  emptyText,
  addLabel,
  onAdd,
  headerActions = false,
}: OrderListProps) {
  const list = sortByIndex(items || []);
  const [dragId, setDragId] = useState<string | null>(null);
  const dragIdRef = useRef<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);

  // Keep the list selection in sync when the canvas changes the active node.
  useEffect(() => {
    if (!headerActions) return;
    if (activeId && !picked.includes(activeId)) setPicked([activeId]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeId, headerActions]);

  const selected = headerActions ? picked.filter((id) => list.some((it) => it.id === id)) : [];
  const selectedSet = new Set(selected);

  useEffect(() => {
    if (headerActions && selected.length !== picked.length) setPicked(selected);
  }, [headerActions, picked, selected]);

  useEffect(() => {
    onPickedChange?.(picked);
  }, [onPickedChange, picked]);

  useEffect(() => () => onPickedChange?.([]), [onPickedChange]);

  const selectRow = (event: MouseEvent, id: string) => {
    if (event.ctrlKey || event.metaKey) {
      setPicked((current) =>
        current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
      );
      return;
    }
    setPicked([id]);
    onSelect?.(id);
  };

  const canMove = (dir: number) => selected.some((id) => {
    const position = list.findIndex((it) => it.id === id);
    const target = position + dir;
    return position >= 0 && target >= 0 && target < list.length && !selectedSet.has(list[target].id);
  });

  const moveSelected = (dir: number) => {
    if (!selected.length) return;
    if (api.moveIndexMany) api.moveIndexMany(selected, dir);
    else selected.forEach((id) => api.moveIndex(id, dir));
  };

  const handleDrop = (targetId: string) => {
    const id = dragIdRef.current;
    if (!id || id === targetId) {
      dragIdRef.current = null;
      setDragId(null);
      return;
    }
    const pos = list.findIndex((it) => it.id === targetId);
    api.setIndex?.(id, pos >= 0 ? pos : list.length);
    dragIdRef.current = null;
    setDragId(null);
  };

  return (
    <Panel
      title={title}
      right={
        headerActions || onAdd ? (
          <span className="list-head-actions">
            {headerActions && (
              <>
                <button
                  className="icon-mini"
                  title="Move selected up"
                  disabled={!canMove(-1)}
                  onClick={() => moveSelected(-1)}
                >
                  ↑
                </button>
                <button
                  className="icon-mini"
                  title="Move selected down"
                  disabled={!canMove(1)}
                  onClick={() => moveSelected(1)}
                >
                  ↓
                </button>
              </>
            )}
            {onAdd && (
              <button className="btn sm" onClick={onAdd} title={addLabel}>
                + Add
              </button>
            )}
          </span>
        ) : null
      }
    >
      {!list.length && <p className="muted">{emptyText}</p>}
      {list.map((item, pos) => {
        const active = headerActions ? selectedSet.has(item.id) : activeId === item.id;
        return (
          <div
            key={item.id}
            className={
              'list-row' + (active ? ' active' : '') + (dragId === item.id ? ' dragging' : '')
            }
            draggable
            onClick={
              headerActions
                ? (event) => {
                    if ((event.target as HTMLElement).closest('input, button, label')) return;
                    selectRow(event, item.id);
                  }
                : undefined
            }
            onDragStart={(e) => {
              e.dataTransfer.setData('text/plain', item.name);
              dragIdRef.current = item.id;
              setDragId(item.id);
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => handleDrop(item.id)}
            onDragEnd={() => {
              dragIdRef.current = null;
              setDragId(null);
            }}
          >
            {headerActions ? (
              <>
                <input
                  type="checkbox"
                  className="list-check"
                  aria-label={`Include ${item.name} in the section`}
                  checked={item.checked !== false}
                  onChange={(e) => onToggle?.(item.id, e.target.checked)}
                  onClick={(e) => e.stopPropagation()}
                  title="Remove this control from the section"
                />
                <button
                  className="list-name link"
                  onClick={(e) => {
                    e.stopPropagation();
                    selectRow(e, item.id);
                  }}
                >
                  {item.name}
                </button>
              </>
            ) : onToggle ? (
              <label className="list-name page-list-column-toggle" onClick={(e) => e.stopPropagation()}>
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => onToggle(item.id, e.target.checked)}
                />
                <span title={item.name}>{item.name}</span>
              </label>
            ) : (
              <>
                <span className="badge">#{item.index ?? pos}</span>
                <button className="list-name link" onClick={(e) => { e.stopPropagation(); onSelect?.(item.id); }}>
                  {item.name}
                </button>
              </>
            )}
            {!headerActions && (
              <>
                <button className="icon-mini" title="Move up" disabled={pos === 0} onClick={() => api.moveIndex(item.id, -1)}>
                  ↑
                </button>
                <button className="icon-mini" title="Move down" disabled={pos === list.length - 1} onClick={() => api.moveIndex(item.id, 1)}>
                  ↓
                </button>
              </>
            )}
          </div>
        );
      })}
    </Panel>
  );
}
