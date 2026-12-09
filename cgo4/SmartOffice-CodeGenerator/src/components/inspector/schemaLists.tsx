import { useState } from 'react';
import { startDrag } from '../../lib/dnd';
import type { ChildNode, Doc, PageNode, SectionNode } from '../../types/model';
import type { EditorApi } from '../../types/ui';
import { SearchBox } from './shared';

/* ---------- schema lists (drag sources) ---------- */

interface TabSchemaListProps {
  doc: Doc;
  page: PageNode;
  activeId: string;
  api: EditorApi;
}

export function TabSchemaList({ doc, page, activeId, api }: TabSchemaListProps) {
  const schemaTabs = doc.schemas?.tabs?.tabs || [];
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState('');

  if (!schemaTabs.length) return <p className="muted">No tab schema imported.</p>;

  const q = search.trim().toLowerCase();
  const filtered = schemaTabs.filter((st) => {
    if (!q) return true;
    if (st.name.toLowerCase().includes(q)) return true;
    return (st.children || []).some((c) => c.name.toLowerCase().includes(q));
  });

  return (
    <div className="schema-list">
      <SearchBox value={search} onChange={setSearch} placeholder="Filter tabs…" />
      {filtered.map((st) => {
        const instance = (page.tabs || []).find((t) => t.schemaKey === st.key);
        const checked = !!instance?.visible;
        const isClosed = closed[st.key];
        const children = st.children || [];
        const shownChildren = q
          ? children.filter(
              (c) => c.name.toLowerCase().includes(q) || st.name.toLowerCase().includes(q)
            )
          : children;
        return (
          <div key={st.key} className={'schema-item' + (instance ? ' present' : '')}>
            <div
              className={'schema-row' + (instance && activeId === instance.id ? ' active' : '')}
              draggable
              onDragStart={(e) => startDrag(e, { source: 'schema', kind: 'tab', key: st.key })}
              title="Drag onto the tab bar to add this parent tab"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => api.toggleSchemaTab(st, e.target.checked)}
                onClick={(e) => e.stopPropagation()}
                title="Show / hide this tab"
              />
              <span className="schema-name">{st.name}</span>
              <button
                className="icon-mini"
                title={isClosed ? 'Expand child tabs' : 'Collapse child tabs'}
                onClick={() => setClosed((c) => ({ ...c, [st.key]: !c[st.key] }))}
              >
                {isClosed ? '▸' : '▾'}
              </button>
              <span className="drag-grip">⠿</span>
            </div>
            {!isClosed &&
              shownChildren.map((sc) => {
                const child = instance?.children?.find((c) => c.schemaKey === sc.key);
                return (
                  <div
                    key={sc.key}
                    className={'schema-row child' + (child && activeId === child.id ? ' active' : '')}
                    draggable
                    onDragStart={(e) =>
                      startDrag(e, { source: 'schema', kind: 'child', tabKey: st.key, key: sc.key })
                    }
                    title="Drag onto the child-tab bar to add this child tab"
                  >
                    <input
                      type="checkbox"
                      checked={!!child?.visible}
                      disabled={!instance}
                      onChange={(e) => api.toggleSchemaChild(st, sc, e.target.checked)}
                      onClick={(e) => e.stopPropagation()}
                      title={instance ? 'Show / hide this child tab' : 'Add the parent tab first'}
                    />
                    <span className="schema-name">{sc.name}</span>
                    <span className="drag-grip">⠿</span>
                  </div>
                );
              })}
          </div>
        );
      })}
      {!filtered.length && <p className="muted">No tabs match “{search}”.</p>}
    </div>
  );
}

interface SectionSchemaListProps {
  child: ChildNode;
  api: EditorApi;
}

export function SectionSchemaList({ child, api }: SectionSchemaListProps) {
  const schema = api.doc.schemas?.sections?.sections || [];
  const [search, setSearch] = useState('');

  if (!schema.length) return <p className="muted">No section schema imported.</p>;

  const q = search.trim().toLowerCase();
  const filtered = schema.filter((ss) => ss.name.toLowerCase().includes(q));

  return (
    <div className="schema-list">
      <SearchBox value={search} onChange={setSearch} placeholder="Filter sections…" />
      {filtered.map((ss) => {
        const count = (child.sections || []).filter((s) => s.schemaKey === ss.key).length;
        return (
          <div
            key={ss.key}
            className={'schema-row' + (count ? ' present' : '')}
            draggable
            onDragStart={(e) => startDrag(e, { source: 'schema', kind: 'section', key: ss.key })}
            title="Drag into the section grid"
          >
            <span className="schema-name">{ss.name}</span>
            {count > 0 && <span className="badge">×{count}</span>}
            <button
              className="icon-mini"
              title="Add this section"
              onClick={() => api.addSectionByKey(child.id, ss.key)}
            >
              +
            </button>
            <span className="drag-grip">⠿</span>
          </div>
        );
      })}
      {!filtered.length && <p className="muted">No sections match “{search}”.</p>}
    </div>
  );
}

interface ColumnListProps {
  doc: Doc;
  section: SectionNode;
  api: EditorApi;
}

export function ColumnList({ doc, section, api }: ColumnListProps) {
  const tables = doc.schemas?.tables?.tables || [];
  const [tableName, setTableName] = useState(
    () => section.controls?.[0]?.table || tables[0]?.name || ''
  );
  const [search, setSearch] = useState('');

  if (!tables.length) return <p className="muted">No table schema imported.</p>;

  const table = tables.find((t) => t.name === tableName) || tables[0];
  const q = search.trim().toLowerCase();
  const filteredCols = (table.columns || []).filter((col) =>
    (col.label || col.name).toLowerCase().includes(q)
  );

  return (
    <div>
      {tables.length > 1 && (
        <div className="row">
          <label>Table</label>
          <div className="ctl">
            <select
              className="select"
              value={table.name}
              onChange={(e) => setTableName(e.target.value)}
            >
              {tables.map((t) => (
                <option key={t.key} value={t.name}>
                  {t.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}
      <SearchBox value={search} onChange={setSearch} placeholder="Filter columns…" />
      <div className="schema-list">
        {filteredCols.map((col) => {
          const used = (section.controls || []).filter(
            (c) => c.table === table.name && c.field === col.name
          ).length;
          return (
            <div
              key={col.key}
              className={'schema-row' + (used ? ' present' : '')}
              draggable
              onDragStart={(e) =>
                startDrag(e, {
                  source: 'schema',
                  kind: 'column',
                  table: table.name,
                  field: col.name,
                  label: col.label,
                })
              }
              title={`${col.label} (${col.type}) — drag into a section`}
            >
              <span className="schema-name">{col.label}</span>
              {used > 0 && <span className="badge">×{used}</span>}
              <button
                className="icon-mini"
                title="Add as control"
                onClick={() => api.addColumn(section.id, table.name, col.name)}
              >
                +
              </button>
              <span className="drag-grip">⠿</span>
            </div>
          );
        })}
        {!filteredCols.length && <p className="muted">No columns match “{search}”.</p>}
      </div>
    </div>
  );
}
