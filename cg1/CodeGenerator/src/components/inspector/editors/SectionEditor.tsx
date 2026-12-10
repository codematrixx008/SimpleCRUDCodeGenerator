import RelatedSectionSetup from './RelatedSectionSetup';
import { canSetupRelated } from '../../../model/relatedSectionSetup';
import RelatedGridEditor from './RelatedGridEditor';
import { useState } from 'react';
import type { ReactNode } from 'react';
import type { LocateEntry, SectionNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import InspectorTabs from '../InspectorTabs';
import OrderList from '../OrderList';
import GridSettingsEditor from './GridSettingsEditor';
import { newGridSettings } from '../../../model/designerGridSettings';
import { findModuleTable } from '../../../model/pageList';
import SectionToolbarEditor from './SectionToolbarEditor';
import { Check, GridFields, IndexControl, Panel, Row } from '../shared';

interface SectionEditorProps {
  entry: LocateEntry;
  api: EditorApi;
  footer: ReactNode;
}

export default function SectionEditor({ entry, api, footer }: SectionEditorProps) {
  const section = entry.node as SectionNode;
  const rapid=canSetupRelated(entry)&&!!api.createRelatedBundle;
  const [tabName, setTabName] = useState(rapid?'Setup':'Settings');
  const table = entry.tab ? findModuleTable(entry.tab, api.doc.schemas.tables) : api.doc.schemas.tables.tables.find((item) => item.id === entry.page.primaryTableId);
  const grid = section.gridSettings ?? (table ? newGridSettings(table) : undefined);
  const linkedComponent = !!(section.relatedGrid?.ComponentDesignPageID || section.relatedGrid?.componentDesignClientKey);
  const tabs=rapid?['Setup','Fields','Advanced','Settings','Menu']:['Settings', ...(section.sectionType === 'List' ? ['Grid'] : ['Controls']), ...(entry.child ? ['Menu'] : [])];
  const activeTab=tabs.includes(tabName)?tabName:'Settings';

  return (
    <InspectorTabs tabs={tabs} active={activeTab} onChange={setTabName} footer={footer}>
      {rapid&&<div hidden={activeTab!=='Setup'&&activeTab!=='Fields'}><RelatedSectionSetup key={`${section.id}:${section.gridSettings?.tableId??0}`} entry={entry} api={api} tab={activeTab} onFields={()=>setTabName('Fields')} onAdvanced={()=>setTabName('Advanced')}/></div>}
      {activeTab === 'Settings' && (
        <>
          <Panel title="Section">
            <Row label="Name">
              <input
                className="text-input"
                value={section.name}
                onChange={(e) => api.update(section.id, { name: e.target.value }, 'name')}
              />
            </Row>
            <Row label="Section type">
              <select
                className="select"
                disabled={!!section.relatedGrid || !!section.gridSettings || section.controls.length > 0}
                value={section.sectionType || 'List'}
                onChange={(e) =>
                  api.update(section.id, { sectionType: e.target.value as 'List' | 'Detail' })
                }
              >
                <option value="List">SectionList</option>
                <option value="Detail">SectionDetail</option>
              </select>
            </Row>
            <IndexControl node={section} api={api} />
            <Check label="Visible in application" checked={section.visible !== false}
              onChange={(visible) => api.update(section.id, { visible })} />
            <Check label="Collapsible" checked={section.isCollapsible !== false}
              onChange={(isCollapsible) => api.update(section.id, { isCollapsible })} />
            <Check label="Expanded by default" checked={section.defaultExpanded !== false}
              onChange={(defaultExpanded) => api.update(section.id, { defaultExpanded })} />
          </Panel>

          <Panel title="Grid placement">
            <GridFields node={section} api={api} maxSpan={entry.page.layoutUnits ?? 8} />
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
            <button className="btn danger" onClick={() => api.remove(section.id)}>
              Delete section
            </button>
          </div>
        </>
      )}
      {(activeTab === 'Grid'||activeTab==='Advanced') && grid && <>{linkedComponent ? <Panel title="Grid configuration"><Row label="GridId"><span>{grid.gridId}</span></Row></Panel> : <GridSettingsEditor key={section.id} value={grid} tables={api.doc.schemas.tables}
        onChange={(gridSettings) => api.update(section.id, { gridSettings, ...(gridSettings.tableId !== section.gridSettings?.tableId ? { relatedGrid: undefined } : {}) })} />}
        {entry.child && <RelatedGridEditor entry={entry} api={api} />}</>}
      {activeTab === 'Menu' && <SectionToolbarEditor key={section.id} section={section} api={api} />}
      {activeTab === 'Controls' && (
        <OrderList
          title="Controls in this section"
          items={section.controls.map((c) => ({
            id: c.id,
            name: c.label || c.name,
            index: c.index,
          }))}
          onPickedChange={api.setControlListSelection}
          onSelect={(id) => api.select('Control', id)}
          onToggle={(id, checked) => {
            if (!checked) api.remove(id);
          }}
          api={api}
          emptyText="No controls yet. Add table columns from the DbColumn panel."
          addLabel="Add first table column"
          onAdd={() => api.addControl(section.id)}
          headerActions
        />
      )}
    </InspectorTabs>
  );
}
