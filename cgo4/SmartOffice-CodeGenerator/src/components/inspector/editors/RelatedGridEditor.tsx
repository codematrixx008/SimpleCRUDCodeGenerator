import { useEffect, useRef, useState } from 'react';
import { designerApi, type DesignerEntityType } from '../../../api/designerApi';
import { componentSnapshot, linkComponentPatch, validateComponentReferences } from '../../../model/relatedComponentLink';
import { designChoices } from '../../../model/relatedDesignPlan';
import { confirmedMappings, ownerCandidates, sqlType, keyColumn, suggestOwnerColumn }  from '../../../model/relatedSectionSetup';
import { defaultSectionGridBinding, isParentDisplayColumn, type SectionGridDraft, type SectionEditorMode } from '../../../model/sectionGridBinding';
import type { DesignerPage } from '../../../models/designer/DesignerDocument';
import type { LocateEntry, SectionNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { Check, Panel, Row } from '../shared';

/** Parent-specific binding, independent of the reusable GridID and Popup design. */
export default function RelatedGridEditor({ entry, api }: { entry: LocateEntry; api: EditorApi }) {
  const section = entry.node as SectionNode;
  const parent = api.doc.schemas.tables.tables.find(t => t.id === entry.page.primaryTableId);
  const source = api.doc.schemas.tables.tables.find(t => t.id === section.gridSettings?.tableId);
  const [catalog, setCatalog] = useState<DesignerPage[]>([]);
  const [entityTypes, setEntityTypes] = useState<DesignerEntityType[]>([]);
  const [entityTypeError, setEntityTypeError] = useState('');
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [componentName, setComponentName] = useState('');
  const [linkBusy, setLinkBusy] = useState(false);
  const current=useRef(api.doc);current.current=api.doc;
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  useEffect(() => {
    let active = true;
    designerApi.designs().then(rows => { if (active) setCatalog(rows); })
      .catch(() => { if (active) setError('Saved designs could not be loaded.'); });
    return () => { active = false; };
  }, []);
  const binding = section.relatedGrid;
  const hasOwnerType = !!binding?.OwnerTypeBinding;
  useEffect(() => {
    if (!hasOwnerType) return;
    let active = true;
    designerApi.entityTypes().then(rows => { if (active) { setEntityTypes(rows); setEntityTypeError(''); } })
      .catch(() => { if (active) setEntityTypeError('Entity type catalog could not be loaded.'); });
    return () => { active = false; };
  }, [hasOwnerType]);
  const change = (patch: Partial<SectionGridDraft>) => api.update(section.id, {
    relatedGrid: { ...defaultSectionGridBinding(), ...binding, ...patch },
  });
  const drafts = api.doc.pages.filter(p => p.rootKind === 'Popup' && p.purpose === 'AddEdit' && p.primaryTableId === source?.id && !api.doc.persistence?.identities[p.id]);
  const choices = catalog.filter(p => p.IsActive && p.PrimaryTableID === source?.id && p.LayoutType === 'Popup' && p.DesignPurpose === 'AddEdit');
  const linked = !!(binding?.ComponentDesignPageID || binding?.componentDesignClientKey);
  const components = catalog.filter(p => p.IsActive && p.PrimaryTableID === source?.id && p.LayoutType === 'Component' && p.DesignPurpose === 'Custom');
  const componentValue = binding?.componentDesignClientKey ? `draft:${binding.componentDesignClientKey}` : String(binding?.ComponentDesignPageID ?? '');
  async function linkComponent(id: number) {
    if (!binding || !id || linkBusy || !parent || !source) return;
    const before=current.current;
    setLinkBusy(true); setError('');
    try {
      const ref=designChoices(before,catalog,source.id,'Component').find(c=>c.pageId===id||!!c.clientKey&&before.persistence?.identities[c.clientKey]?.entityId===id);
      if(!ref)throw Error('The selected component is no longer available.');
      const saved=ref.pageId?await designerApi.load(ref.pageId):undefined;
      if(!mounted.current||current.current!==before)return;
      const snapshot=componentSnapshot(before,ref,saved);
      validateComponentReferences(before,catalog,source.id,snapshot.definition);
      if(binding.OwnerTypeBinding&&!entityTypes.some(e=>e.EntityTypeCode===binding.OwnerTypeBinding!.EntityTypeCode))throw Error('Select a registered entity type.');
      const prior=confirmedMappings(before,parent.id,source.id).some(b=>b.RelatedColumnID===binding.RelatedColumnID&&!b.OwnerTypeBinding);
      const patch=linkComponentPatch(parent,source,binding,snapshot,prior);
      api.update(section.id,patch);
    } catch (failure) { if(mounted.current)setError(failure instanceof Error ? failure.message : 'SectionList could not be linked.'); }
    finally { if(mounted.current)setLinkBusy(false); }
  }
  const value = binding?.designClientKey ? `draft:${binding.designClientKey}` : binding?.AddEditDesignPageID ? String(binding.AddEditDesignPageID) : '';
  return <Panel title="Related records">
    <Check label="Bind to parent record" checked={!!binding} disabled={linked} onChange={enabled => api.update(section.id, {
      relatedGrid: linked ? binding : enabled ? { ...defaultSectionGridBinding(), ParentColumnID: parent?.metadata?.primaryKeyColumnId, RelatedColumnID:parent&&source?suggestOwnerColumn(parent,source):undefined } : undefined,
    })} />
    {binding && <>
      {parent&&sqlType(keyColumn(parent))!=='int'&&<p role="alert">Register the parent primary key SQL Data Type as int in global metadata.</p>}
      {source&&binding.OwnerTypeBinding&&sqlType(source.columns.find(c=>c.id===binding.OwnerTypeBinding!.RelatedColumnID))!=='int'&&<p role="alert">Select a distinct owner type field with registered SQL Data Type int (not just logical integer).</p>}
      {section.gridSettings?.executionMode==='Specialized'&&!linked&&<p className="small">Use Setup to register or link the reviewed reusable specialized contract. Independent placement is legacy and is not a complete generation contract.</p>}
      <Row label="Section Component"><select className="select" aria-label="Section Component" value={componentValue} disabled={linkBusy||linked} onChange={e=>{
        if (!e.target.value) return;
        else void linkComponent(Number(e.target.value));
      }}>
        <option value="">Independent placement (legacy)</option>
        {componentValue&&!components.some(p=>String(p.PageID)===componentValue)&&<option value={componentValue}>Linked design {componentValue}</option>}
        {components.map(p=><option key={p.PageID} value={p.PageID}>{p.PageName}</option>)}
      </select></Row>
      {!linked && <>
        <Row label="New Component"><input className="text-input" value={componentName} placeholder="Design name" onChange={e=>setComponentName(e.target.value)} /></Row>
        <button className="btn sm" type="button" disabled={!section.gridSettings || section.gridSettings.executionMode==='Specialized' || !componentName.trim() || ((binding.AllowAdd || binding.AllowEdit) && !binding.AddEditDesignPageID && !binding.designClientKey)} onClick={()=>api.createSectionComponent(section.id,componentName.trim())}>Create Reusable SectionList</button>
      </>}
      {binding.componentDesignClientKey && <button type="button" className="btn sm" onClick={()=>api.select('Page',binding.componentDesignClientKey!)}>Open component draft</button>}
      {/* Parent field is resolved from the parent table PK; keep the read-only editor for future use.
      <Row label="Parent field"><span>{parent?.columns.find(c => c.id === binding.ParentColumnID)?.label ?? 'Select primary table'}</span></Row>
      */}
      {linked && <Row label="Parent display field"><select aria-label="Parent display field" className="select" value={binding.ParentDisplayColumnID ?? ''} onChange={e=>change({ParentDisplayColumnID:Number(e.target.value)||undefined})}>
        <option value="">None</option>
        {binding.ParentDisplayColumnID != null && !parent?.columns.some(c=>c.id===binding.ParentDisplayColumnID && isParentDisplayColumn(c)) && <option value={binding.ParentDisplayColumnID}>Column #{binding.ParentDisplayColumnID} (invalid; reselect)</option>}
        {parent?.columns.filter(isParentDisplayColumn).map(c=><option key={c.id} value={c.id}>{c.label}</option>)}
      </select></Row>}
      <Row label="Related field"><select aria-label="Related field" className="select" value={binding.RelatedColumnID ?? ''} onChange={e => change({ RelatedColumnID: Number(e.target.value) || undefined })}>
        <option value="">Select field</option>{binding.RelatedColumnID!=null && parent&&source&&!ownerCandidates(parent,source,section.gridSettings?.executionMode==='Specialized'&&hasOwnerType).some(c=>c.id===binding.RelatedColumnID)&&<option value={binding.RelatedColumnID}>Current field (verify SQL type)</option>}{parent&&source&&ownerCandidates(parent,source,section.gridSettings?.executionMode==='Specialized'&&hasOwnerType).map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
      </select></Row>
      <Row label="Add/Edit Design"><select aria-label="Add/Edit Design" className="select" value={value} disabled={linked} onChange={e => change({ designClientKey: e.target.value.startsWith('draft:') ? e.target.value.slice(6) : undefined,
        AddEditDesignPageID: e.target.value && !e.target.value.startsWith('draft:') ? Number(e.target.value) : undefined })}>
        <option value="">Select design</option>
        {value && !value.startsWith('draft:') && !choices.some(p => String(p.PageID) === value) && <option value={value}>Design #{value} (verify on save)</option>}
        {choices.map(p => <option key={p.PageID} value={p.PageID}>{p.PageName}</option>)}
        {drafts.map(p => <option key={p.id} value={`draft:${p.id}`}>{p.name} (draft)</option>)}
      </select></Row>
      <Row label="Open Mode"><select aria-label="Open Mode" className="select" value={binding.EditorMode ?? 'popup'} onChange={e => change({ EditorMode: e.target.value as SectionEditorMode })}>
        <option value="popup">Popup</option><option value="inline">Inline</option><option value="inline-outside">Inline Outside</option>
      </select></Row>
      {<Check label="Entity-type owner binding" checked={hasOwnerType} onChange={enabled => change({ OwnerTypeBinding: enabled ? { RelatedColumnID: 0, EntityTypeCode: '' } : undefined })} />}
      {binding.OwnerTypeBinding && <>
        <Row label="Owner type field"><select aria-label="Owner type field" className="select" value={binding.OwnerTypeBinding.RelatedColumnID || ''} onChange={e => change({ OwnerTypeBinding: { ...binding.OwnerTypeBinding!, RelatedColumnID: Number(e.target.value) } })}>
          <option value="">Select field</option>{binding.OwnerTypeBinding.RelatedColumnID>0&&!source?.columns.some(c=>c.id===binding.OwnerTypeBinding!.RelatedColumnID&&sqlType(c)==='int')&&<option value={binding.OwnerTypeBinding.RelatedColumnID}>Current field (requires SQL int)</option>}{source?.columns.filter(c => c.id !== binding.RelatedColumnID && c.id!==source.metadata?.primaryKeyColumnId && sqlType(c)==='int').map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
        </select></Row>
        <Row label="Owner type"><select aria-label="Owner type" className="select" disabled={!!entityTypeError} value={binding.OwnerTypeBinding.EntityTypeCode} onChange={e => change({ OwnerTypeBinding: { ...binding.OwnerTypeBinding!, EntityTypeCode: e.target.value } })}>
          <option value="">Select owner type</option>
          {binding.OwnerTypeBinding.EntityTypeCode && !entityTypes.some(t=>t.EntityTypeCode===binding.OwnerTypeBinding!.EntityTypeCode) && <option value={binding.OwnerTypeBinding.EntityTypeCode}>{binding.OwnerTypeBinding.EntityTypeCode} (verify on save)</option>}
          {entityTypes.map(t=><option key={t.EntityTypeId} value={t.EntityTypeCode}>{t.EntityTypeName} ({t.EntityTypeCode})</option>)}
        </select></Row>
        {entityTypeError && <div role="alert">{entityTypeError}</div>}
      </>}
      <button type="button" className="btn sm" disabled={!!binding.componentDesignClientKey || (!linked && (!binding.AddEditDesignPageID || !!binding.designClientKey))} onClick={() => api.generateRelatedSection(section.id)}>Generate Related Section</button>
      {error && <div role="alert">{error}</div>}
      <Row label="New design"><input className="text-input" aria-label="New Add/Edit design name" value={name} placeholder={source ? `${source.name}AddEdit` : 'Name'} onChange={e => setName(e.target.value)} /></Row>
      <button type="button" className="btn sm" disabled={linked || section.gridSettings?.executionMode==='Specialized' || !source || !name.trim()} onClick={() => api.createRelatedDesign(section.id, name.trim())}>Create Add/Edit Design</button>
      {binding.designClientKey && <button type="button" className="btn sm" onClick={() => api.select('Page', binding.designClientKey!)}>Open draft design</button>}
      <Check label="Allow Add" checked={binding.AllowAdd} onChange={AllowAdd => change({ AllowAdd })} />
      <Check label="Allow Edit" checked={binding.AllowEdit} onChange={AllowEdit => change({ AllowEdit })} />
      <Check label="Allow Delete" checked={binding.AllowDelete} onChange={AllowDelete => change({ AllowDelete })} />
    </>}
  </Panel>;
}
