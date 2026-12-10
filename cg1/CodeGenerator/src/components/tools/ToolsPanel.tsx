import { designChoices } from '../../model/relatedDesignPlan';
import { isRootKind } from '../../model/designerRootRules';
import SavedPagesPanel, { type SavedPagesPanelProps } from './SavedPagesPanel';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import type { Doc, TableColumn, TableSchemaItem } from '../../types/model';
import type { DragPayload, SchemaModalTab, ToolKey, ToolsAvailability } from '../../types/ui';
import { startDrag } from '../../lib/dnd';
import { SearchBox } from '../inspector/shared';
import { Icon } from '../ui/icons';
import type { IconName } from '../ui/icons';
import TreeView, { type TreeItem } from '../ui/TreeView';
import DockPinButton from '../layout/DockPinButton';

const TOOLS: ReadonlyArray<{ key: ToolKey; label: string; icon: IconName }> = [
  { key: 'Page', label: 'Page', icon: 'tabLayout' },
  { key: 'Popup', label: 'Popup', icon: 'detailLayout' },
  { key: 'Component', label: 'Component', icon: 'fieldLayout' },
  { key: 'Drawer', label: 'Drawer', icon: 'listLayout' },
  { key: 'tabControl', label: 'TabControl', icon: 'tabLayout' },
  { key: 'pageList', label: 'PageList Control', icon: 'schema' },
  { key: 'sectionList', label: 'SectionList', icon: 'listLayout' },
  { key: 'sectionDetail', label: 'SectionDetail', icon: 'detailLayout' },
  { key: 'control', label: 'Control', icon: 'fieldLayout' },
];

type NavigationTab = 'modules' | 'pages';
type ToolsTab = 'structure' | 'dbColumn';
type DockGroup = 'navigation' | 'tools';

function storedNumber(key: string, fallback: number): number {
  try { const value = Number(localStorage.getItem(key)); return Number.isFinite(value) && value > 0 ? value : fallback; }
  catch { return fallback; }
}

function storedPin(key: string): boolean {
  try { return localStorage.getItem(key) !== 'false'; }
  catch { return true; }
}

const findSection = (doc: Doc, id: string | null) => {
  if (!id) return null;
  for (const page of doc.pages) {
    const direct = page.sections?.find((section) => section.id === id);
    if (direct) return direct;
    for (const tab of page.tabs || []) {
      for (const child of tab.children || []) {
        const section = (child.sections || []).find((s) => s.id === id);
        if (section) return section;
      }
    }
  }
  return null;
};

export interface SelectedDbColumn {
  tableKey: string;
  columnKey: string;
}

interface ToolsPanelProps {
  doc: Doc;
  rootPending: boolean;
  boundTableId?: number | null;
  savedPages: SavedPagesPanelProps;
  can: ToolsAvailability;
  sectionsBlocked: boolean;
  selectedSectionId: string | null;
  selectedSectionName: string | null;
  selectedTableName?: string | null;
  selectedDbColumn: SelectedDbColumn | null;
  onRelatedSource?: (payload: Extract<DragPayload,{source:'related'}>) => void;
  onTool: (tool: ToolKey) => void;
  onOpenSchemas: (tab?: SchemaModalTab) => void;
  onSelectDbColumn: (table: TableSchemaItem, column: TableColumn) => void;
  onAddDbColumn: (table: TableSchemaItem, column: TableColumn) => void;
  onAddAllDbColumns: (table: TableSchemaItem) => void;
}

/** Left sidebar: saved pages, structure tools and draggable database columns. */
export default function ToolsPanel({
  doc,
  rootPending,
  boundTableId,
  savedPages,
  can,
  sectionsBlocked,
  selectedSectionId,
  selectedSectionName,
  selectedTableName,
  selectedDbColumn,
  onTool,
  onRelatedSource,
  onOpenSchemas,
  onSelectDbColumn,
  onAddDbColumn,
  onAddAllDbColumns,
}: ToolsPanelProps) {
  const [navigationTab, setNavigationTab] = useState<NavigationTab>('modules');
  const [toolsTab, setToolsTab] = useState<ToolsTab>('structure');
  const [relatedExpanded, setRelatedExpanded] = useState({tables:false,components:false});
  const [navigationPinned, setNavigationPinned] = useState(() => storedPin('designer-navigation-pinned'));
  const [toolsPinned, setToolsPinned] = useState(() => storedPin('designer-tools-pinned'));
  const [flyout, setFlyout] = useState<DockGroup | null>(null);
  const [split, setSplit] = useState(() => Math.max(20, Math.min(80, storedNumber('designer-left-dock-split', 58))));
  const [tableKey, setTableKey] = useState('');
  const [search, setSearch] = useState('');
  const viewportWidth = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const [width, setWidth] = useState(() => storedNumber('designer-left-dock-width', viewportWidth <= 1100 ? 240 : 280));
  const sidebar = useRef<HTMLElement>(null);
  const drag = useRef<{ pointerId: number; x: number; width: number; scale: number } | null>(null);
  const splitDrag = useRef<{ pointerId: number; y: number; split: number; height: number } | null>(null);
  const stack = useRef<HTMLDivElement>(null);
  const maxWidth = Math.max(220, Math.min(560, Math.floor(viewportWidth * 0.45)));
  const resize = (next: number) => setWidth(Math.max(220, Math.min(maxWidth, Math.round(next))));
  const anyPinned = navigationPinned || toolsPinned;
  const togglePin = (group: DockGroup) => {
    if (group === 'navigation') setNavigationPinned((value) => !value);
    else setToolsPinned((value) => !value);
    setFlyout(null);
  };

  useEffect(() => { try { localStorage.setItem('designer-navigation-pinned', String(navigationPinned)); } catch { /* optional UI state */ } }, [navigationPinned]);
  useEffect(() => { try { localStorage.setItem('designer-tools-pinned', String(toolsPinned)); } catch { /* optional UI state */ } }, [toolsPinned]);
  useEffect(() => { try { localStorage.setItem('designer-left-dock-width', String(width)); } catch { /* optional UI state */ } }, [width]);
  useEffect(() => { try { localStorage.setItem('designer-left-dock-split', String(split)); } catch { /* optional UI state */ } }, [split]);
  useEffect(() => {
    if (!flyout) return;
    const closeOutside = (event: PointerEvent) => { if (!sidebar.current?.contains(event.target as Node)) setFlyout(null); };
    const closeEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') setFlyout(null); };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeEscape);
    return () => { document.removeEventListener('pointerdown', closeOutside); document.removeEventListener('keydown', closeEscape); };
  }, [flyout]);

  const tables = useMemo(() => doc.schemas?.tables?.tables || [], [doc.schemas?.tables?.tables]);
  const table = boundTableId !== undefined ? tables.find((t) => t.id === boundTableId) :
    tables.find((t) => t.key === tableKey) ||
    tables.find((t) => t.name === selectedTableName) ||
    tables[0];

  useEffect(() => {
    setToolsTab(selectedSectionId ? 'dbColumn' : 'structure');
  }, [selectedSectionId]);

  useEffect(() => {
    const match = selectedTableName && tables.find((t) => t.name === selectedTableName);
    if (match) setTableKey(match.key);
  }, [selectedTableName, tables]);

  const toolEnabled = (key: ToolKey): boolean => {
    if (isRootKind(key)) return rootPending;
    if (rootPending) return false;
    if (key === 'tabControl') return can.tabControl;
    if (key === 'pageList') return can.pageList;
    if (key === 'control') return can.control;
    return can.section;
  };

  const disabledReason = (key: ToolKey): string => {
    if (key === 'tabControl') return 'Available on pages without tabs.';
    if (key === 'pageList') return 'Available in List child tabs.';
    if (sectionsBlocked && (key === 'sectionList' || key === 'sectionDetail')) {
      return 'Sections are unavailable in List child tabs with a PageList.';
    }
    if (key !== 'control' && !can.section) return 'Add or select a child tab first.';
    if (key === 'control' && !can.control) return 'Add or select a section first.';
    return '';
  };

  const q = search.trim().toLowerCase();
  const columns = (table?.columns || []).filter((col) =>
    `${col.label} ${col.name} ${col.type}`.toLowerCase().includes(q)
  );
  const sectionControls = findSection(doc, selectedSectionId)?.controls || [];
  const usedCount = (column: TableColumn): number =>
    table
      ? sectionControls.filter((c) => c.table === table.name && c.field === column.name).length
      : 0;
  const toolItems: TreeItem[] = TOOLS.map((tool) => {
    const disabled = !toolEnabled(tool.key);
    const reason = isRootKind(tool.key) ? 'Choose a root on a blank design.' : disabledReason(tool.key);
    return {
      id: tool.key, label: tool.label, icon: tool.icon,
      title: disabled && reason ? `${tool.label} — ${reason}` : tool.label,
      disabled, draggable: !disabled,
      onDragStart: (event) => startDrag(event, { source: 'tool', tool: tool.key }),
      onSelect: () => onTool(tool.key),
    };
  });
  const workspaceId=savedPages.workspaceId??'default';
  const relatedItems:TreeItem[] = onRelatedSource ? [
    {id:'drd-tables',label:'Registered Tables',icon:'schema',expanded:relatedExpanded.tables,onToggle:()=>setRelatedExpanded(old=>({...old,tables:!old.tables})),children:tables.map(t=>{
      const payload={source:'related',kind:'table',tableId:t.id,workspaceId} as const;
      return {id:`drd-table:${t.id}`,label:t.metadata?.tableLabel||t.name,icon:'schema',draggable:true,
        title:`Drag ${t.name} onto a Detail tab or empty SectionList`,onDragStart:e=>startDrag(e,payload),onSelect:()=>onRelatedSource(payload)};
    })},
    {id:'drd-components',label:'Reusable Components',icon:'folder',expanded:relatedExpanded.components,onToggle:()=>setRelatedExpanded(old=>({...old,components:!old.components})),children:tables.flatMap(t=>designChoices(doc,savedPages.pages,t.id,'Component').map(c=>{
      const payload={source:'related',kind:'component',tableId:t.id,workspaceId,component:c.value} as const;
      return {id:`drd-component:${c.value}`,label:c.label,icon:'fieldLayout',draggable:true,title:`Add ${c.label} to current Detail tab`,onDragStart:e=>startDrag(e,payload),onSelect:()=>onRelatedSource(payload)};
    }))},
  ]:[];
  const columnItems: TreeItem[] = columns.map((col) => {
    const active = !!(table && selectedDbColumn && selectedDbColumn.tableKey === table.key && selectedDbColumn.columnKey === col.key);
    return {
      id: col.key, label: col.label, title: table ? `${col.label} (${col.type}) — drag into ${selectedSectionName || 'a section'}` : col.label,
      icon: 'fieldLayout', active, draggable: true,
      onDragStart: (event) => {
        if (table) startDrag(event, { source: 'schema', kind: 'column', table: table.name, field: col.name, label: col.label });
      },
      onSelect: () => { if (table) onSelectDbColumn(table, col); },
      trailing: <><span className="db-col-type">{col.type || 'text'}</span><button type="button" className="icon-mini db-col-add" title={selectedSectionId ? 'Add as control to selected section' : 'Select a section first'} aria-label={`Add ${col.label} to selected section`} disabled={!selectedSectionId || !table} onClick={() => { if (table) onAddDbColumn(table, col); }}><Icon name="plus" /></button>{usedCount(col) > 0 && <span className="db-col-used" title="Already used in this section">●</span>}</>,
    };
  });

  return (
    <aside className={'sidebar tools-panel designer-edge-dock' + (!anyPinned ? ' dock-auto-hidden' : '')} aria-label="Designer tools" ref={sidebar}
      style={{ width: anyPinned ? Math.min(width, maxWidth) : 28, '--dock-panel-width': `${Math.min(width, maxWidth)}px` } as CSSProperties}
      onMouseLeave={() => { if (flyout && !sidebar.current?.querySelector('.dock-group.flyout-open')?.contains(document.activeElement)) setFlyout(null); }}>
      {anyPinned && <div className="tools-panel-resizer" role="separator" aria-label="Resize left sidebar" aria-orientation="vertical" aria-valuemin={220} aria-valuemax={maxWidth} aria-valuenow={Math.min(width, maxWidth)} tabIndex={0}
        onPointerDown={(event) => {
          if (event.button !== 0 || !sidebar.current || drag.current) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { pointerId: event.pointerId, x: event.clientX, width: sidebar.current.offsetWidth, scale: sidebar.current.currentCSSZoom ?? 1 };
        }}
        onPointerMove={(event) => {
          const start = drag.current;
          if (start?.pointerId === event.pointerId) resize(start.width + (event.clientX - start.x) / start.scale);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={(event) => {
          const current = sidebar.current?.offsetWidth ?? width;
          switch (event.key) {
            case 'ArrowLeft': resize(current - 16); break;
            case 'ArrowRight': resize(current + 16); break;
            case 'Home': resize(220); break;
            case 'End': resize(maxWidth); break;
            default: return;
          }
          event.preventDefault();
        }}
      />}
      {(!navigationPinned || !toolsPinned) && <div className="dock-rail" aria-label="Auto-hidden left panels">
        {!navigationPinned && <button type="button" className={'dock-rail-tab' + (flyout === 'navigation' ? ' active' : '')} aria-expanded={flyout === 'navigation'}
          onMouseEnter={() => setFlyout('navigation')} onClick={() => setFlyout('navigation')}>Modules / Pages</button>}
        {!toolsPinned && <button type="button" className={'dock-rail-tab' + (flyout === 'tools' ? ' active' : '')} aria-expanded={flyout === 'tools'}
          onMouseEnter={() => setFlyout('tools')} onClick={() => setFlyout('tools')}>UI Structure / DbColumn</button>}
      </div>}
      <div className="dock-stack" ref={stack}>
        <section className={'dock-group' + (navigationPinned ? ' docked' : ' flyout') + (flyout === 'navigation' ? ' flyout-open' : '')}
          aria-label="Module and page explorer" style={navigationPinned ? { flex: toolsPinned ? `0 0 ${split}%` : '1 1 0' } : undefined}>
          <div className="dock-group-head">
            <div className="panel-tabs" role="tablist" aria-label="Module and page panels">
              <button type="button" role="tab" aria-selected={navigationTab === 'modules'} className={'panel-tab' + (navigationTab === 'modules' ? ' active' : '')} onClick={() => setNavigationTab('modules')}>Modules</button>
              <button type="button" role="tab" aria-selected={navigationTab === 'pages'} className={'panel-tab' + (navigationTab === 'pages' ? ' active' : '')} onClick={() => setNavigationTab('pages')}>Pages</button>
            </div>
            <DockPinButton label="module and page explorer" pinned={navigationPinned} onToggle={() => togglePin('navigation')} />
          </div>
          <div className="panel-tab-body" role="tabpanel" aria-label={navigationTab === 'modules' ? 'Modules' : 'Pages'}>
            <SavedPagesPanel {...savedPages} relatedChoices={Object.fromEntries(tables.flatMap(t=>designChoices(doc,savedPages.pages,t.id,'Component').flatMap(c=>{const id=c.pageId??(c.clientKey?doc.persistence?.identities[c.clientKey]?.entityId:undefined);return id==null?[]:[[id,c.value]];})))} tables={tables} view={navigationTab} onViewChange={setNavigationTab} />
          </div>
        </section>
        {navigationPinned && toolsPinned && <div className="dock-splitter" role="separator" aria-label="Resize left dock groups" aria-orientation="horizontal" aria-valuemin={20} aria-valuemax={80} aria-valuenow={split} tabIndex={0}
          onPointerDown={event => { if (event.button !== 0 || !stack.current) return; event.currentTarget.setPointerCapture(event.pointerId); splitDrag.current = { pointerId: event.pointerId, y: event.clientY, split, height: stack.current.clientHeight }; }}
          onPointerMove={event => { const start = splitDrag.current; if (start?.pointerId === event.pointerId) setSplit(Math.max(20, Math.min(80, Math.round(start.split + (event.clientY - start.y) * 100 / start.height)))); }}
          onLostPointerCapture={() => { splitDrag.current = null; }}
          onKeyDown={event => { if (event.key === 'ArrowUp' || event.key === 'ArrowDown') { setSplit(value => Math.max(20, Math.min(80, value + (event.key === 'ArrowDown' ? 5 : -5)))); event.preventDefault(); } }} />}
        <section className={'dock-group' + (toolsPinned ? ' docked' : ' flyout') + (flyout === 'tools' ? ' flyout-open' : '')}
          aria-label="Structure and database tools" style={toolsPinned ? { flex: '1 1 0' } : undefined}>
          <div className="dock-group-head">
            <div className="panel-tabs" role="tablist" aria-label="Structure and database panels">
              <button type="button" role="tab" aria-selected={toolsTab === 'structure'} className={'panel-tab' + (toolsTab === 'structure' ? ' active' : '')} onClick={() => setToolsTab('structure')}>UI Structure</button>
              <button type="button" role="tab" aria-selected={toolsTab === 'dbColumn'} className={'panel-tab' + (toolsTab === 'dbColumn' ? ' active' : '')} onClick={() => setToolsTab('dbColumn')}>DbColumn</button>
            </div>
            <DockPinButton label="structure and database tools" pinned={toolsPinned} onToggle={() => togglePin('tools')} />
          </div>
          {toolsTab === 'structure' ? (
        <div className="panel-tab-body" role="tabpanel" aria-label="UI Structure">
          <TreeView items={toolItems} label="UI structure tools" className="structure-tree" />
          {!!relatedItems.length && <TreeView items={relatedItems} label="Related design sources" /> }

          <section className="schema-group compact-schema" aria-label="Schemas">
            <span className="tool-icon" aria-hidden="true"><Icon name="schema" /></span>
            <span className="compact-schema-text">
              <strong>Schemas</strong>
              <small>
                {doc.schemas?.tabs?.tabs?.length || 0} tabs ·{' '}
                {doc.schemas?.sections?.sections?.length || 0} sections ·{' '}
                {tables.length} tables
              </small>
            </span>
            <button
              type="button"
              className="icon-mini"
              title="Import / edit schemas"
              aria-label="Import / edit schemas"
              onClick={() => onOpenSchemas('tabs')}
            >
              <Icon name="schema" />
            </button>
          </section>

          <section className="canvas-legend" aria-labelledby="canvas-legend-title">
            <h2 id="canvas-legend-title">Canvas colors</h2>
            <ol>
              {['Page', 'Tab', 'Child', 'Section', 'Control'].map((kind, index) => (
                <li key={kind}>
                  {index > 0 && <span className="legend-arrow" aria-hidden="true">›</span>}
                  <span className={`chip ${kind.toLowerCase()}`}>{kind}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      ) : (
        <div className="panel-tab-body dbcolumn-panel" role="tabpanel" aria-label="DbColumn">
          <label className="db-field">
            <span>Table schema</span>
            <select
              className="select"
              value={table?.key || ''}
              disabled={boundTableId !== undefined || !tables.length}
              onChange={(e) => {
                setTableKey(e.target.value);
                setSearch('');
              }}
            >
              {!table && <option value="">{boundTableId !== undefined ? "Select Primary Table in Properties" : "No database tables available"}</option>}
              {tables.map((t) => (
                <option key={t.key} value={t.key}>{t.name}</option>
              ))}
            </select>
          </label>

          {!!relatedItems.length && <details className="drd-sources"><summary>Related tables / components</summary><TreeView items={relatedItems} label="Related design sources" /></details>}
          <p className="db-target muted small">
            Drop into: <b>{selectedSectionName || 'Select a section first'}</b>
          </p>

          <SearchBox value={search} onChange={setSearch} placeholder="Filter columns…" />

          <button
            type="button"
            className="btn sm primary wide db-add-all"
            disabled={!selectedSectionId || !table || !table.columns.length}
            title={
              selectedSectionId && table
                ? `Add all ${table.columns.length} columns of “${table.name}” to ${selectedSectionName}`
                : 'Select a section first'
            }
            onClick={() => table && onAddAllDbColumns(table)}
          >
            + Add all columns
          </button>

          <div className="db-column-list">
            <TreeView items={columnItems} label="Database columns" />
            {!columns.length && (
              <p className="muted small">
                {table ? 'No columns match the filter.' : 'Import a table schema to see its columns.'}
              </p>
            )}
          </div>
        </div>
      )}
        </section>
      </div>
    </aside>
  );
}
