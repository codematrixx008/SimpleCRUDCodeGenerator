import { useState } from 'react';
import type { ReactNode } from 'react';
import { childMenuButtons, isListChild, uid } from '../../../model';
import type { ChildNode, LocateEntry, TopMenuButton } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import InspectorTabs from '../InspectorTabs';
import OrderList from '../OrderList';
import { SectionSchemaList } from '../schemaLists';
import { Check, IndexControl, Panel, Row, SearchBox, TabNameField } from '../shared';

interface ChildEditorProps {
  entry: LocateEntry;
  api: EditorApi;
  footer: ReactNode;
}

export default function ChildEditor({ entry, api, footer }: ChildEditorProps) {
  const child = entry.node as ChildNode;
  const sectionsBlocked = isListChild(child);
  const tab = entry.tab;
  const [tabName, setTabName] = useState('Settings');
  const [customLabel, setCustomLabel] = useState('');
  const [selectedMenuId, setSelectedMenuId] = useState<string | null>(null);
  const [menuSearch, setMenuSearch] = useState('');
  const buttons = childMenuButtons(child);
  const filteredButtons = buttons.filter((button) =>
    button.label.toLowerCase().includes(menuSearch.trim().toLowerCase())
  );
  const selectedMenuIndex = buttons.findIndex((button) => button.id === selectedMenuId);
  const saveMenu = (next: TopMenuButton[]) => api.update(child.id, { menuButtons: next });
  const toggleButton = (id: string, visible: boolean) =>
    saveMenu(buttons.map((button) => (button.id === id ? { ...button, visible } : button)));
  const moveSelectedMenu = (dir: -1 | 1) => {
    const target = selectedMenuIndex + dir;
    if (selectedMenuIndex < 0 || target < 0 || target >= buttons.length) return;
    const next = [...buttons];
    [next[selectedMenuIndex], next[target]] = [next[target], next[selectedMenuIndex]];
    saveMenu(next);
  };
  const addCustomButton = () => {
    const label = customLabel.trim();
    if (!label) return;
    saveMenu([
      ...buttons,
      {
        id: `custom-${uid('menu')}`,
        label,
        icon: 'plus',
        visible: true,
        custom: true,
      },
    ]);
    setCustomLabel('');
  };
  const removeCustomButton = (id: string) => {
    if (selectedMenuId === id) setSelectedMenuId(null);
    saveMenu(buttons.filter((button) => button.id !== id));
  };

  return (
    <InspectorTabs tabs={['Settings', 'Sections', 'Menu']} active={tabName} onChange={setTabName} footer={footer}>
      {tabName === 'Settings' && (
        <>
          <Panel title="Child tab">
            <TabNameField key={child.id} node={child} api={api} />
            <Row label="ChildTabType">
              <select
                className="select"
                value={child.childTabType || 'List'}
                onChange={(e) =>
                  api.update(child.id, { childTabType: e.target.value as 'List' | 'Detail' })
                }
              >
                <option value="List">List</option>
                <option value="Detail">Detail</option>
              </select>
            </Row>
            <Check
              checked={child.visible}
              onChange={(v) => api.update(child.id, { visible: v })}
              label="Show this child tab in the designer"
            />
            <IndexControl node={child} api={api} />
          </Panel>
          <Panel title="Quick actions">
            <div className="btn-group">
              <button className="btn sm" onClick={api.autoLayout}>
                Auto layout grid
              </button>
              <button className="btn sm primary" onClick={api.finalSave}>
                Final Save
              </button>
            </div>
          </Panel>
          <div className="p-buttons">
            <button className="btn danger" onClick={() => api.remove(child.id)}>
              Delete child tab
            </button>
          </div>
        </>
      )}
      {tabName === 'Sections' && (
        <>
          <OrderList
            title="Sections in this child tab"
            items={child.sections}
            activeId={entry.node.id}
            onSelect={(id) => api.select('Section', id)}
            api={api}
            emptyText={sectionsBlocked
              ? 'Sections are unavailable in List child tabs with a PageList.'
              : 'No sections yet. Drop a Section tool here.'}
            addLabel="Add section"
            onAdd={sectionsBlocked ? undefined : () => api.addSection(child.id)}
          />
          {!sectionsBlocked && (
            <Panel title="Section schema">
              <SectionSchemaList child={child} api={api} />
            </Panel>
          )}
          <Panel title="Grid">
            <button className="btn sm" onClick={api.autoLayout}>
              Auto layout grid
            </button>
          </Panel>
        </>
      )}
      {tabName === 'Menu' && (
        <>
          <Panel title="Menu bar">
            <Check
              checked={child.showMenuBar !== false}
              onChange={(v) => api.update(child.id, { showMenuBar: v })}
              label="Show the top menu bar on this child tab"
            />
          </Panel>
          <Panel title="Top menu buttons">
            <div className="menu-order-bar">
              <span className="muted small">
                {selectedMenuIndex >= 0
                  ? `Order: ${selectedMenuIndex + 1} of ${buttons.length}`
                  : 'Select a button to reorder'}
              </span>
              <span className="menu-order-actions">
                <button
                  type="button"
                  className="icon-mini"
                  title="Move selected button up"
                  disabled={selectedMenuIndex <= 0}
                  onClick={() => moveSelectedMenu(-1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="icon-mini"
                  title="Move selected button down"
                  disabled={selectedMenuIndex < 0 || selectedMenuIndex >= buttons.length - 1}
                  onClick={() => moveSelectedMenu(1)}
                >
                  ↓
                </button>
              </span>
            </div>
            <div className="menu-config-section">
              <SearchBox value={menuSearch} onChange={setMenuSearch} placeholder="Filter menu buttons…" />
              <div className="menu-config-list">
                {filteredButtons.map((button) => (
                <div
                  key={button.id}
                  className={
                    'menu-config-row' + (selectedMenuId === button.id ? ' selected' : '')
                  }
                  onClick={() => setSelectedMenuId(button.id)}
                >
                  <input
                    type="checkbox"
                    checked={button.visible}
                    aria-label={`Show ${button.label}`}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => toggleButton(button.id, e.target.checked)}
                  />
                  <span className="menu-config-label">{button.label}</span>
                  {button.custom && <span className="badge">custom</span>}
                  {button.custom && (
                    <button
                      type="button"
                      className="icon-mini"
                      title="Remove this custom button"
                      onClick={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        removeCustomButton(button.id);
                      }}
                    >
                      ✕
                    </button>
                  )}
                </div>
              ))}
            </div>
            </div>
          </Panel>
          <Panel title="Add top menu button">
            <div className="row">
              <label>Label</label>
              <div className="ctl">
                <input
                  className="text-input"
                  value={customLabel}
                  placeholder="e.g. Send email"
                  onChange={(e) => setCustomLabel(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addCustomButton();
                  }}
                />
              </div>
            </div>
            <button className="btn sm primary" onClick={addCustomButton} disabled={!customLabel.trim()}>
              + Add button
            </button>
          </Panel>
          <Panel title="Defaults">
            <button className="btn sm" onClick={() => saveMenu(childMenuButtons({ ...child, menuButtons: undefined }))}>
              Reset to type defaults
            </button>
          </Panel>
        </>
      )}
    </InspectorTabs>
  );
}
