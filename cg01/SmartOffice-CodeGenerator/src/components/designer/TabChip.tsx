import { useEffect, useRef, useState } from 'react';
import { normalizeTabName } from '../../model';
import type { ChildNode, NodeKind, TabNode } from '../../types/model';
import type { DragPayload, DropTarget } from '../../types/ui';
import { LockGlyph } from './shared';
import { useDropZone } from './useDropZone';

interface TabChipProps {
  tab: TabNode;
  active: boolean;
  selected: boolean;
  onSelect: (kind: NodeKind, id: string) => void;
  onRename?: (id: string, name: string) => void;
  onDropPayload: (payload: DragPayload, target: DropTarget) => void;
  onContextMenu: (kind: NodeKind, id: string, x: number, y: number) => void;
}

/** Parent tab in the tab strip. Also accepts dropped child tabs / tabs. */
export function TabChip({
  tab,
  active,
  selected,
  onSelect,
  onRename,
  onDropPayload,
  onContextMenu,
}: TabChipProps) {
  const drop = useDropZone((payload) => onDropPayload(payload, { kind: 'tab', tabId: tab.id }));
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(tab.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(tab.name);
      // Focus after the input is mounted.
      const frame = requestAnimationFrame(() => inputRef.current?.select());
      return () => cancelAnimationFrame(frame);
    }
  }, [editing, tab.name]);

  const commit = () => {
    const name = normalizeTabName(draft);
    if (name && name !== tab.name) onRename?.(tab.id, name);
    setEditing(false);
  };

  const cancel = () => {
    setDraft(tab.name);
    setEditing(false);
  };

  const className =
    'tab-chip dropzone' +
    (active ? ' active' : '') +
    (selected ? ' selected' : '') +
    (tab.visible ? '' : ' is-hidden') +
    (tab.locked ? ' locked' : '') +
    (drop.over ? ' drop-over' : '') +
    (editing ? ' is-editing' : '');

  return (
    <button
      className={className}
      title={`${tab.name}${tab.visible ? '' : ' · hidden'} · double-click to rename`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('Tab', tab.id);
      }}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDraft(tab.name);
        setEditing(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu('Tab', tab.id, e.clientX, e.clientY);
      }}
      {...drop.handlers}
    >
      {editing ? (
        <input
          ref={inputRef}
          className="tab-rename-input"
          value={draft}
          aria-label="Rename tab"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
          }}
        />
      ) : (
        <span className="tab-name">{tab.name}</span>
      )}
      <span className={'mini-eye' + (tab.visible ? ' on' : '')} title={tab.visible ? 'Visible in generated application' : 'Hidden in generated application'} aria-label={tab.visible ? 'Visible in application' : 'Hidden in application'}>{tab.visible ? '●' : '○'}</span>
      <LockGlyph node={tab} />
    </button>
  );
}

interface ChildChipProps {
  child: ChildNode;
  active: boolean;
  selected: boolean;
  onSelect: (kind: NodeKind, id: string) => void;
  onRename?: (id: string, name: string) => void;
  onContextMenu: (kind: NodeKind, id: string, x: number, y: number) => void;
}

/** Child tab in the child strip. */
export function ChildChip({ child, active, selected, onSelect, onRename, onContextMenu }: ChildChipProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(child.name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (editing) {
      setDraft(child.name);
      const frame = requestAnimationFrame(() => inputRef.current?.select());
      return () => cancelAnimationFrame(frame);
    }
  }, [editing, child.name]);

  const commit = () => {
    const name = normalizeTabName(draft);
    if (name && name !== child.name) onRename?.(child.id, name);
    setEditing(false);
  };
  const cancel = () => {
    setDraft(child.name);
    setEditing(false);
  };

  const className =
    'child-chip' +
    (active ? ' active' : '') +
    (selected ? ' selected' : '') +
    (child.visible ? '' : ' is-hidden') +
    (child.locked ? ' locked' : '') +
    (editing ? ' is-editing' : '');

  return (
    <button
      className={className}
      title={`${child.name}${child.visible ? '' : ' · hidden'} · double-click to rename`}
      onClick={(e) => {
        e.stopPropagation();
        onSelect('Child', child.id);
      }}
      onDoubleClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        setDraft(child.name);
        setEditing(true);
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onContextMenu('Child', child.id, e.clientX, e.clientY);
      }}
    >
      {editing ? (
        <input
          ref={inputRef}
          className="tab-rename-input"
          value={draft}
          aria-label="Rename child tab"
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              commit();
            } else if (e.key === 'Escape') {
              e.preventDefault();
              cancel();
            }
          }}
        />
      ) : (
        <span className="child-name">{child.name}</span>
      )}
      {!child.visible && <span className="mini-eye" title="Hidden in generated application" aria-label="Hidden in application">○</span>}
      <LockGlyph node={child} />
    </button>
  );
}
