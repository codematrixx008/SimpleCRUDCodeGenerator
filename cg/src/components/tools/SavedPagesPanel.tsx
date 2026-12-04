import { useEffect, useState } from 'react';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../../types/model';
import { Icon } from '../ui/icons';
import TreeView, { type TreeItem } from '../ui/TreeView';

export interface SavedPagesPanelProps {
  pages: DesignerPage[];
  workspaceId?: string;
  tables?: TableSchemaItem[];
  selectedId: number | null;
  loading: boolean;
  error: string;
  busy: boolean;
  onOpen: (pageId: number) => void;
  onRefresh: () => void;
  onNewPage: () => void;
}

export default function SavedPagesPanel({ pages, tables = [], workspaceId = 'default', selectedId, loading, error, busy,
  onOpen, onRefresh, onNewPage }: SavedPagesPanelProps) {
  const [query, setQuery] = useState('');
  const storageKey = `smartoffice-design-groups-v1:${workspaceId}`;
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) ?? '{}');
      return Object.fromEntries(Object.entries(value).filter(([, open]) => typeof open === 'boolean')) as Record<string, boolean>;
    } catch { return {}; }
  });
  useEffect(() => {
    try { localStorage.setItem(storageKey, JSON.stringify(expanded)); } catch { /* UI preference only. */ }
  }, [storageKey, expanded]);
  const search = query.trim().toLowerCase();
  const groups = new Map<string, { name: string; designs: DesignerPage[] }>();
  for (const page of pages) {
    const key = String(page.PrimaryTableID ?? 'unassigned');
    const name = tables.find((table) => table.id === page.PrimaryTableID)?.name ?? (page.PrimaryTableID == null ? 'Unassigned' : `Table ${key}`);
    const group = groups.get(key) ?? { name, designs: [] };
    group.designs.push(page); groups.set(key, group);
  }
  const items: TreeItem[] = [...groups.entries()].sort((a,b) => a[1].name.localeCompare(b[1].name)).map(([key, group]) => ({
    id: `module:${key}`,
    label: `${group.name} (${group.designs.length})`,
    title: `${group.name} (${group.designs.length})`,
    searchText: group.name,
    icon: 'folder',
    iconClassName: 'folder',
    expanded: expanded[key] ?? group.designs.some((page) => page.PageID === selectedId),
    onToggle: () => setExpanded((previous) => ({ ...previous, [key]: !(previous[key] ?? group.designs.some((page) => page.PageID === selectedId)) })),
    children: group.designs.map((page) => ({
      id: `design:${page.PageID}`,
      label: page.PageName,
      title: page.PageTitle || page.PageName,
      searchText: `${group.name} ${page.PageName} ${page.PageTitle} ${page.LayoutType ?? ''} ${page.DesignPurpose ?? ''}`,
      icon: 'file',
      iconClassName: 'design',
      selected: page.PageID === selectedId,
      disabled: busy,
      onSelect: () => onOpen(page.PageID),
    })),
  }));
  return <section className="saved-pages-panel" aria-label="Saved designs">
    <div className="saved-pages-heading"><strong>Module Designs</strong>
      <button type="button" className="btn sm" disabled={busy || loading} onClick={onRefresh}>Refresh</button>
      <button type="button" className="icon-mini" title="New design" aria-label="New design" disabled={busy} onClick={onNewPage}><Icon name="plus" /></button>
    </div>
    <input className="text-input" type="search" aria-label="Search designs" placeholder="Search module or design…" value={query} onChange={(event) => setQuery(event.target.value)} />
    {error && <p className="ws-error small" role="alert">{error}</p>}
    {loading && <p className="muted small" role="status">Loading designs…</p>}
    <div className="saved-pages-list tree-view-scroll">
      <TreeView items={items} label="Module designs" query={search} />
      {!loading && !error && !pages.length && <p className="muted small">No saved designs.</p>}
    </div>
  </section>;
}
