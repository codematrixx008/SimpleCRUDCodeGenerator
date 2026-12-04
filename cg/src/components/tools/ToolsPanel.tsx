import { isRootKind } from '../../model/designerRootRules';
import SavedPagesPanel, { type SavedPagesPanelProps } from './SavedPagesPanel';
import { useEffect, useMemo, useState } from 'react';
import type { Doc, TableColumn, TableSchemaItem } from '../../types/model';
import type { SchemaModalTab, ToolKey, ToolsAvailability } from '../../types/ui';
import { startDrag } from '../../lib/dnd';
import { SearchBox } from '../inspector/shared';
import { Icon } from '../ui/icons';
import type { IconName } from '../ui/icons';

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

type SidebarTab = 'pages' | 'structure' | 'dbColumn';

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
  onOpenSchemas,
  onSelectDbColumn,
  onAddDbColumn,
  onAddAllDbColumns,
}: ToolsPanelProps) {
  const [tab, setTab] = useState<SidebarTab>('pages');
  const [tableKey, setTableKey] = useState('');
  const [search, setSearch] = useState('');

  const tables = useMemo(() => doc.schemas?.tables?.tables || [], [doc.schemas?.tables?.tables]);
  const table = boundTableId !== undefined ? tables.find((t) => t.id === boundTableId) :
    tables.find((t) => t.key === tableKey) ||
    tables.find((t) => t.name === selectedTableName) ||
    tables[0];

  useEffect(() => {
    // Keep page navigation open; preserve contextual switching between editing tools.
    setTab((current) => current === 'pages' ? current : selectedSectionId ? 'dbColumn' : 'structure');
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

  return (
    <aside className="sidebar tools-panel" aria-label="Designer tools">
      <div className="panel-tabs" role="tablist" aria-label="Sidebar panels">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'pages'}
          className={'panel-tab' + (tab === 'pages' ? ' active' : '')}
          onClick={() => setTab('pages')}
        >
          Designs
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'structure'}
          className={'panel-tab' + (tab === 'structure' ? ' active' : '')}
          onClick={() => setTab('structure')}
        >
          UI Structure
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'dbColumn'}
          className={'panel-tab' + (tab === 'dbColumn' ? ' active' : '')}
          onClick={() => setTab('dbColumn')}
        >
          DbColumn
        </button>
      </div>

      {tab === 'pages' ? (
        <div className="panel-tab-body" role="tabpanel" aria-label="Designs">
          <SavedPagesPanel {...savedPages} tables={tables} />
        </div>
      ) : tab === 'structure' ? (
        <div className="panel-tab-body" role="tabpanel" aria-label="UI Structure">
          <div className="tool-grid">
            {TOOLS.map((tool) => {
              const disabled = !toolEnabled(tool.key);
              const reason = isRootKind(tool.key) ? "Choose a root on a blank design." : disabledReason(tool.key);
              return (
                <button
                  key={tool.key}
                  type="button"
                  className={'tool-tile tool-' + tool.key}
                  aria-label={tool.label}
                  aria-disabled={disabled}
                  title={disabled && reason ? `${tool.label} — ${reason}` : tool.label}
                  draggable={!disabled}
                  onDragStart={(event) => {
                    if (!disabled) startDrag(event, { source: 'tool', tool: tool.key });
                  }}
                  onClick={() => {
                    if (!disabled) onTool(tool.key);
                  }}
                >
                  <Icon name={tool.icon} />
                  <span className="tool-label">{tool.label}</span>
                </button>
              );
            })}
          </div>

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
            {columns.map((col) => {
              const active = !!(
                table && selectedDbColumn &&
                selectedDbColumn.tableKey === table.key &&
                selectedDbColumn.columnKey === col.key
              );
              const used = usedCount(col);
              return (
                <div
                  key={col.key}
                  className={'db-column-row' + (active ? ' active' : '') + (used ? ' present' : '')}
                  draggable
                  onDragStart={(e) => {
                    if (!table) return;
                    startDrag(e, {
                      source: 'schema',
                      kind: 'column',
                      table: table.name,
                      field: col.name,
                      label: col.label,
                    });
                  }}
                  onClick={() => table && onSelectDbColumn(table, col)}
                  title={table ? `${col.label} (${col.type}) — drag into ${selectedSectionName || 'a section'}` : ''}
                >
                  <span className="db-col-icon" aria-hidden="true"><Icon name="fieldLayout" /></span>
                  <span className="db-col-name">
                    <b>{col.label}</b>
                  </span>
                  <span className="db-col-type">{col.type || 'text'}</span>
                  <button
                    type="button"
                    className="icon-mini db-col-add"
                    title={selectedSectionId ? 'Add as control to selected section' : 'Select a section first'}
                    aria-label={`Add ${col.label} to selected section`}
                    disabled={!selectedSectionId || !table}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (table) onAddDbColumn(table, col);
                    }}
                  >
                    <Icon name="plus" />
                  </button>
                  <span className="drag-grip" aria-hidden="true">⠿</span>
                </div>
              );
            })}
            {!columns.length && (
              <p className="muted small">
                {table ? 'No columns match the filter.' : 'Import a table schema to see its columns.'}
              </p>
            )}
          </div>
        </div>
      )}
    </aside>
  );
}
