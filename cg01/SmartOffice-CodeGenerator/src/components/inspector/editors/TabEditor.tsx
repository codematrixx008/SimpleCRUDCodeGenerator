import { sortByIndex } from '../../../model';
import type { Doc, LocateEntry, PageNode, TabNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { TabSchemaList } from '../schemaLists';
import { Check, IndexControl, Panel, TabNameField } from '../shared';

interface TabEditorProps {
  entry: LocateEntry;
  doc: Doc;
  page: PageNode;
  showHidden: boolean;
  api: EditorApi;
}

export default function TabEditor({ entry, doc, page, showHidden, api }: TabEditorProps) {
  const tab = entry.node as TabNode;

  return (
    <>
      <Panel title="Tab">
        <TabNameField key={tab.id} node={tab} api={api} />
        <Check
          checked={tab.visible}
          onChange={(v) => api.update(tab.id, { visible: v })}
          label="Show this tab in the designer"
        />
        <IndexControl node={tab} api={api} />
        {!showHidden && !tab.visible && (
          <p className="muted small">
            This tab is hidden. Turn on “Show hidden” in the toolbar to see it.
          </p>
        )}
      </Panel>

      <Panel title="Child tabs in this tab">
        <div className="btn-group">
          <button className="btn sm" onClick={() => api.addChild(tab.id)}>
            + Add child tab
          </button>
        </div>
        <div className="schema-list">
          {sortByIndex(tab.children || []).map((child) => (
            <div key={child.id} className={'list-row' + (child.visible ? '' : ' is-hidden')}>
              <button className="list-name link" onClick={() => api.select('Child', child.id)}>
                {child.name}
              </button>
              <input
                type="checkbox"
                checked={!!child.visible}
                onChange={(e) => api.update(child.id, { visible: e.target.checked })}
                title="Show / hide"
              />
              <button className="icon-mini" onClick={() => api.moveIndex(child.id, -1)}>
                ↑
              </button>
              <button className="icon-mini" onClick={() => api.moveIndex(child.id, 1)}>
                ↓
              </button>
            </div>
          ))}
          {!(tab.children || []).length && <p className="muted">No child tabs yet.</p>}
        </div>
      </Panel>

      <Panel title="Tab schema">
        <TabSchemaList doc={doc} page={page} activeId={entry.node.id} api={api} />
      </Panel>

      <Panel title="Parent tabs in this page">
        <div className="schema-list">
          {sortByIndex(page.tabs || []).map((t) => (
            <div key={t.id} className={'list-row' + (t.visible ? '' : ' is-hidden')}>
              <button className="list-name link" onClick={() => api.select('Tab', t.id)}>
                {t.name}
              </button>
              <input
                type="checkbox"
                checked={!!t.visible}
                onChange={(e) => api.update(t.id, { visible: e.target.checked })}
                title="Show / hide"
              />
              <button className="icon-mini" onClick={() => api.moveIndex(t.id, -1)}>
                ↑
              </button>
              <button className="icon-mini" onClick={() => api.moveIndex(t.id, 1)}>
                ↓
              </button>
            </div>
          ))}
        </div>
      </Panel>

      <div className="p-buttons">
        <button className="btn danger" onClick={() => api.remove(tab.id)}>
          Delete tab
        </button>
      </div>
    </>
  );
}
