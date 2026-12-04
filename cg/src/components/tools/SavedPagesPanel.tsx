import { useEffect, useState } from 'react';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../../types/model';
import { Icon } from '../ui/icons';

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
  return <section className="saved-pages-panel" aria-label="Saved designs">
    <div className="saved-pages-heading"><strong>Module Designs</strong>
      <button type="button" className="btn sm" disabled={busy || loading} onClick={onRefresh}>Refresh</button>
      <button type="button" className="icon-mini" title="New design" aria-label="New design" disabled={busy} onClick={onNewPage}><Icon name="plus" /></button>
    </div>
    <input className="text-input" type="search" aria-label="Search designs" placeholder="Search module or design…" value={query} onChange={(event) => setQuery(event.target.value)} />
    {error && <p className="ws-error small" role="alert">{error}</p>}
    {loading && <p className="muted small" role="status">Loading designs…</p>}
    <div className="saved-pages-list">
      {[...groups.entries()].sort((a,b) => a[1].name.localeCompare(b[1].name)).map(([key, group]) => {
        const filtered = group.designs.filter((page) => `${group.name} ${page.PageName} ${page.PageTitle} ${page.LayoutType ?? ''} ${page.DesignPurpose ?? ''}`.toLowerCase().includes(search));
        if (!filtered.length) return null;
        const open = !!search || (expanded[key] ?? group.designs.some((page) => page.PageID === selectedId));
        return <div key={key} className="design-group">
          <button className="saved-page-row" type="button" aria-expanded={open} onClick={() => setExpanded((previous) => ({ ...previous, [key]: !open }))}>
            {open ? '▾' : '▸'} {group.name} ({group.designs.length})
          </button>
          {open && filtered.map((page) => <button type="button" key={page.PageID} className={'saved-page-row design-entry' + (page.PageID === selectedId ? ' active' : '')}
            aria-current={page.PageID === selectedId ? 'page' : undefined} disabled={busy} onClick={() => onOpen(page.PageID)} title={page.PageTitle || page.PageName}>
            <span>{page.PageName}</span><small>{page.LayoutType ?? 'Page'}{page.DesignPurpose ? ` · ${page.DesignPurpose}` : ''}</small>
          </button>)}
        </div>;
      })}
      {!loading && !error && !pages.length && <p className="muted small">No saved designs.</p>}
    </div>
  </section>;
}
