import { effectiveRootKind } from '../../../model/designerRootRules';
import type { DesignPurpose } from '../../../types/model';
import { useEffect, useState } from 'react';
import { designerApi, type CrudModuleSummary } from '../../../api/designerApi';
import { isPageName, toPageName } from '../../../model';
import type { Doc, LocateEntry } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import OrderList from '../OrderList';
import { Check, Panel, Row } from '../shared';
import SectionComponentEditor from './SectionComponentEditor';
import CrudModuleCreatePanel from './CrudModuleCreatePanel';

interface PageEditorProps {
  entry: LocateEntry;
  doc: Doc;
  api: EditorApi;
}

export default function PageEditor({ entry, doc, api }: PageEditorProps) {
  const page = entry.page;
  const kind = effectiveRootKind(page);
  const hasTableDependencies = page.tabs.length > 0 || (page.sections ?? []).some(
    section => section.sectionType === 'List' || section.controls.some(control => control.columnId != null));
  const [nameDraft, setNameDraft] = useState(page.name);
  const [nameError, setNameError] = useState('');
  const [registryInstalled, setRegistryInstalled] = useState(false);
  const [creatingModule, setCreatingModule] = useState(false);
  const [modules, setModules] = useState<CrudModuleSummary[]>([]);
  const [moduleStatus, setModuleStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const committedModuleId = doc.persistence?.committed.AppPages.find(p => p.PageID === doc.persistence?.identities[page.id]?.entityId)?.CrudModuleID;
  const main = kind === 'Page' && (page.purpose == null || page.purpose === 'Main');
  const compatibleModules = modules.filter(m => m.TableID === page.primaryTableId);
  const defaultModule = compatibleModules.find(m => m.IsDefault);
  useEffect(() => {
    setCreatingModule(false);
    setRegistryInstalled(false);
    if (!main || page.primaryTableId == null) return;
    let active = true;
    setModuleStatus('loading');
    Promise.all([designerApi.crudModules(), designerApi.crudModuleCapability()]).then(([rows, capability]) => { if (active) { setModules(rows); setRegistryInstalled(capability.Installed); setModuleStatus('ready'); } })
      .catch(() => { if (active) { setModules([]); setModuleStatus('error'); } });
    return () => { active = false; };
  }, [main, page.id, page.primaryTableId]);

  useEffect(() => {
    setNameDraft(page.name);
    setNameError('');
  }, [page.id, page.name]);

  const commitName = () => {
    const trimmed = nameDraft.trim();
    if (!trimmed) {
      setNameError('Page name is required.');
      return;
    }
    if (!isPageName(trimmed)) {
      setNameError('First letter must be uppercase; use letters and numbers only.');
      return;
    }
    if (doc.pages.some((p) => p.id !== page.id && p.name.toLowerCase() === trimmed.toLowerCase())) {
      setNameError('A page with this name already exists.');
      return;
    }
    const next = toPageName(trimmed);
    setNameError('');
    setNameDraft(next);
    if (next !== page.name) api.update(page.id, { name: next }, 'name');
  };

  return (
    <>
      <Panel title={kind ? `${kind} Properties` : "Design Properties"}>
        <Row label="Name">
          <input
            className="text-input"
            value={nameDraft}
            onChange={(e) => {
              setNameDraft(e.target.value);
              setNameError('');
            }}
            onBlur={commitName}
            onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
          />
        </Row>
        {nameError && <div className="error-box small-error">{nameError}</div>}
        <Row label="Title">
          <input className="text-input" aria-label="Title" value={page.pageTitle ?? page.name}
            maxLength={200} onChange={(event) => api.update(page.id, { pageTitle: event.target.value }, 'pageTitle')} />
        </Row>
        {/* <Row label="Root type"><span>{kind ?? 'Not selected'}</span></Row> */}
        <Row label="Primary Table">
          <select className="select" value={page.primaryTableId ?? ''} disabled={committedModuleId != null || (hasTableDependencies && page.primaryTableId != null)}
            onChange={(event) => api.update(page.id, { primaryTableId: event.target.value ? Number(event.target.value) : null, crudModuleId: null })}>
            <option value="">Not assigned</option>
            {doc.schemas.tables.tables.map((table) => <option key={table.id} value={table.id}>{table.name}</option>)}
          </select>
        </Row>
        {main && page.primaryTableId != null && <>
          <Row label="CRUD Module">
            <select className="select" aria-label="CRUD Module" value={page.crudModuleId ?? ''}
              disabled={committedModuleId != null || moduleStatus !== 'ready'}
              onChange={event => api.update(page.id, { crudModuleId: event.target.value ? Number(event.target.value) : null })}>
              <option value="">{defaultModule ? `Default for new page: ${defaultModule.ModuleKey}` : 'No reviewed module selected'}</option>
              {compatibleModules.map(m => <option key={m.CrudModuleID} value={m.CrudModuleID}>{m.ModuleKey}{m.IsDefault ? ' (Default)' : ''}</option>)}
              {page.crudModuleId != null && !compatibleModules.some(m => m.CrudModuleID === page.crudModuleId) && <option value={page.crudModuleId}>Module #{page.crudModuleId} (unavailable)</option>}
            </select>
          </Row>
          <span className="muted small">{moduleStatus === 'error' ? 'Module catalog could not be loaded.' : committedModuleId != null ? 'Saved module association is protected until ownership reassignment is available.' : 'Choose a reviewed module. New pages reuse the registered default on Final Save; existing pages require explicit mapping.'}</span>
          {registryInstalled && moduleStatus === 'ready' && committedModuleId == null && doc.schemas.tables.tables.some(t => t.id === page.primaryTableId && t.metadata?.isStandardGridSource === true) &&
            <button className="btn" onClick={() => setCreatingModule(true)} disabled={creatingModule}>{defaultModule ? 'Register separate module…' : 'Register first module…'}</button>}
          {creatingModule && committedModuleId == null && (() => {
            const table = doc.schemas.tables.tables.find(t => t.id === page.primaryTableId);
            return table && <CrudModuleCreatePanel key={`${page.id}:${table.id}`} table={table} hasDefault={!!defaultModule}
              onCancel={() => setCreatingModule(false)} onCreated={module => {
                setModules(rows => [...rows, module]); setCreatingModule(false);
                api.update(page.id, { crudModuleId: module.CrudModuleID });
              }} />;
          })()}

        </>}
        {/* <Row label="Table ID"><span>{page.primaryTableId ?? '—'}</span></Row> */}
        {hasTableDependencies && page.primaryTableId != null && <span className="muted small">Remove bound controls or grids before changing the primary table. Empty sections can be retained.</span>}
        {kind && <Row label="Purpose"><select className="select" disabled={committedModuleId != null} value={page.purpose ?? (kind === 'Page' ? 'Main' : 'Custom')}
          onChange={(event) => api.update(page.id, { purpose: event.target.value as DesignPurpose })}>
          {['Main','AddEdit','Search','Lookup','Preview','Custom'].map((purpose) => <option key={purpose}>{purpose}</option>)}
        </select></Row>}
        {kind === 'Page' && <Check label="Use in Left Menu" checked={page.showInMenu !== false}
          onChange={(showInMenu) => api.update(page.id, { showInMenu })} />}
        {(kind === 'Popup' || kind === 'Drawer') && <Row label="Width (px)"><input className="text-input" type="number" min={240} max={2400}
          value={page.presentation?.Width ?? 800} onChange={(event) => { const width = Number(event.target.value); if (width >= 240 && width <= 2400) api.update(page.id, { presentation: { ...page.presentation, Width: width } }); }} /></Row>}
        {/* {(kind === 'Popup' || kind === 'Drawer') && <>
          <Row label="Height"><select className="select" value={page.presentation?.Height === undefined || page.presentation.Height === 'Auto' ? 'Auto' : 'Fixed'}
            onChange={event => api.update(page.id, { presentation: { ...page.presentation, Height: event.target.value === 'Auto' ? 'Auto' : 600 } })}>
            <option>Auto</option><option>Fixed</option>
          </select></Row>
          {typeof page.presentation?.Height === 'number' && <Row label="Height (px)"><input className="text-input" type="number" min={120} max={2400} value={page.presentation.Height}
            onChange={event => { const height = Number(event.target.value); if (height >= 120 && height <= 2400) api.update(page.id, { presentation: { ...page.presentation, Height: height } }); }} /></Row>}
          <Row label="Position"><select className="select" value={page.presentation?.Position ?? (kind === 'Drawer' ? 'Right' : 'Center')}
            onChange={event => api.update(page.id, { presentation: { ...page.presentation, Position: event.target.value as 'Center' | 'Right' } })}>
            <option>Center</option><option>Right</option>
          </select></Row>
          {(['ShowHeader', 'ShowFooter', 'ShowCloseButton', 'CloseOnEscape', 'CloseOnOutsideClick'] as const).map((key) =>
            <Check key={key} label={key.replace(/([a-z])([A-Z])/g, '$1 $2')} checked={page.presentation?.[key] ?? key !== 'CloseOnOutsideClick'}
              onChange={value => api.update(page.id, { presentation: { ...page.presentation, [key]: value } })} />)}
        </>} */}
      </Panel>

      {kind === 'Component' && <SectionComponentEditor page={page} api={api} />}

      {/* <OrderList
        title="Pages"
        items={doc.pages}
        activeId={page.id}
        onSelect={(id) => api.select('Page', id)}
        api={{ moveIndex: (id, dir) => api.movePage(id, dir) }}
        emptyText="No pages."
        addLabel="Add page"
        onAdd={api.addPage}
      /> */}

      {/* <Panel title="Quick actions">
        <div className="btn-group">
          <button className="btn sm" disabled={!kind || !!page.sections?.length} onClick={() => api.addTabControl(page.id)}>
            Create Default List & Detail
          </button>
          <button className="btn sm" disabled={!kind || !!page.sections?.length} onClick={() => api.addTab(page.id)}>
            Add parent tab
          </button>
          <button className="btn sm" onClick={api.autoLayout}>
            Auto layout grid
          </button>
        </div>
      </Panel> */}
        <div className="p-buttons">
          <button className="btn danger" onClick={() => api.remove(page.id)}>
            Delete Design
          </button>
        </div>
    </>
  );
}
