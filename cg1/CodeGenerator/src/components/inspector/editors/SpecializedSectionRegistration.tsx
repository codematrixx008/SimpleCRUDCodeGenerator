import { useEffect, useRef, useState } from 'react';
import { designerApi, type DesignerEntityType } from '../../../api/designerApi';
import type { DesignerGridSettings } from '../../../models/designer/DesignerDocument';
import type { LocateEntry, SectionNode, TableSchemaItem } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { designChoices } from '../../../model/relatedDesignPlan';
import { settingsFromCatalog } from '../../../model/designerGridSettings';
import { registeredContractMapping, suggestRegisteredEntityType, type RegisteredRelatedContract } from '../../../model/registeredRelatedContract';
import { layoutsForPage } from '../../../model/relatedSectionSetup';
import profiles from '../../../catalogs/related-section-contracts.json';
import { Panel, Row } from '../shared';

/** Registration is an explicit metadata action. Nothing is written on load or selection. */
export default function SpecializedSectionRegistration({entry,api,parent,table,onAdvanced}:{entry:LocateEntry;api:EditorApi;parent:TableSchemaItem;table:TableSchemaItem;onAdvanced:()=>void}) {
  const section=entry.node as SectionNode;
  const candidates=(profiles as RegisteredRelatedContract[]).filter(p=>p.tableId===table.id && (section.gridSettings?.gridId==null || p.gridId===section.gridSettings.gridId));
  const [choice,setChoice]=useState<number|undefined>();
  const profile=candidates.find(p=>p.gridId===(choice??(candidates.length===1?candidates[0].gridId:undefined)));
  const [grid,setGrid]=useState<DesignerGridSettings>();
  const [entities,setEntities]=useState<DesignerEntityType[]>([]);
  const [entity,setEntity]=useState<string|undefined>();
  const [owner,setOwner]=useState<string>();const [form,setForm]=useState<string>();
  const [confirmed,setConfirmed]=useState(false);const [loading,setLoading]=useState(false);const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');const [retry,setRetry]=useState(0);
  const current=useRef(api);current.current=api;
  const mounted=useRef(true);useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const gridId=profile?.gridId;
  const discriminator=profile?.dependencies.find(d=>d.Role==='EmptyValues')?.OwnerTypeColumnID;
  useEffect(()=>{
    let valid=true;setGrid(undefined);setEntities([]);setConfirmed(false);setError('');setLoading(false);
    if(gridId==null)return;
    setLoading(true);
    Promise.all([designerApi.grid(gridId),discriminator!==undefined?designerApi.entityTypes():Promise.resolve([])]).then(([entry,types])=>{
      if(valid){setGrid(settingsFromCatalog(entry));setEntities(types);}
    }).catch(e=>{if(valid)setError(e instanceof Error?e.message:'Registered grid or entity type could not be loaded.');}).finally(()=>{if(valid)setLoading(false);});
    return()=>{valid=false;};
  },[gridId,discriminator,retry]);
  // A refresh or change to the committed metadata requires confirmation again.
  useEffect(()=>{setConfirmed(false);},[table,parent,api.relatedCatalog?.pages]);
  const catalog=api.relatedCatalog;const pages=catalog?.pages??[];
  const owners=designChoices(api.doc,pages,table.id,'Page');const forms=designChoices(api.doc,pages,table.id,'Popup');
  const ownerValue=owner??(owners.length===1?owners[0].value:owners.length===0?'new':'');
  const formValue=form??(forms.length===1?forms[0].value:forms.length===0?'new':'');
  const oldCode=section.relatedGrid?.OwnerTypeBinding?.EntityTypeCode;
  const entityValue=entity??(oldCode&&entities.some(t=>t.EntityTypeCode===oldCode)?oldCode:suggestRegisteredEntityType(parent,entities));
  const contract=profile&&grid&&grid.gridId===profile.gridId?{profile,grid}:undefined;
  let binding:ReturnType<typeof registeredContractMapping>|undefined;let validation='';
  if(contract)try {binding=registeredContractMapping(parent,table,contract,entityValue);if(discriminator!==undefined&&!entities.some(t=>t.EntityTypeCode===entityValue))throw Error('Select an active owner type from the catalog.');}catch(e){binding=undefined;validation=e instanceof Error?e.message:String(e);}
  const ready=!!binding&&!!ownerValue&&!!formValue&&!catalog?.loading&&!catalog?.error&&!loading&&!saving;
  const register=async()=>{
    if(!ready||!confirmed||!contract||!binding)return;
    const before=api.doc;setSaving(true);setError('');
    try{
      const savedForm=forms.find(f=>f.value===formValue)?.pageId;
      const fields=savedForm?layoutsForPage(await designerApi.load(savedForm),savedForm).filter(l=>l.LayoutType==='Control'&&l.ColumnID!=null).map(l=>l.ColumnID!):undefined;
      if(!mounted.current||current.current.doc!==before||current.current.relatedCatalog?.pages!==catalog?.pages)throw Error('Designer or catalog changed. Review and confirm again.');
      // Preserve explicit mutation and presentation choices on an existing placement; new placements use the reviewed full contract.
      const placement={...section.relatedGrid,...binding,...(section.gridSettings?.gridId!=null&&section.relatedGrid?{AllowAdd:section.relatedGrid.AllowAdd,AllowEdit:section.relatedGrid.AllowEdit,AllowDelete:section.relatedGrid.AllowDelete,EditorMode:section.relatedGrid.EditorMode}: {})};
      const ok=current.current.createRelatedBundle?.({sectionId:section.id,tableId:table.id,binding:placement,gridFields:[],formFields:contract.profile.formColumnIds,owner:ownerValue,form:formValue,existingFormFields:fields,registeredContract:contract});
      if(!ok)setError('Registration was not applied. Review the validation message.');
    }catch(e){if(mounted.current)setError(e instanceof Error?e.message:String(e));}finally{if(mounted.current)setSaving(false);}
  };
  return <>
    <Panel title="Registered specialized contract">
      <p>Reuse the existing runtime grid and authored CRUD. Register a missing reusable component and its form as Designer metadata only.</p>
      {candidates.length===0?<p role="alert">No reviewed registration profile matches this table/GridID. Register the existing named contexts and dependency exports in a Component design, then link it. No Standard grid or route will be created.</p>:<>
        <Row label="Registered grid"><select aria-label="Reviewed specialized grid" className="select" value={profile?.gridId??''} disabled={saving} onChange={e=>{setChoice(Number(e.target.value)||undefined);setConfirmed(false);}}><option value="">Select registered contract</option>{candidates.map(p=><option key={p.gridId} value={p.gridId}>{p.gridId} — {p.routeKey}</option>)}</select></Row>
        {profile&&<><Row label="Component"><span>{profile.componentName}</span></Row><Row label="Owning module"><select className="select" aria-label="Registered owning module" value={ownerValue} disabled={saving} onChange={e=>{setOwner(e.target.value);setConfirmed(false);}}><option value="">Select</option>{owners.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}{!owners.length&&<option value="new">Register existing authored module ({profile.moduleKey})</option>}</select></Row>
          <Row label="Add/Edit"><select className="select" aria-label="Registered Add/Edit form" value={formValue} disabled={saving} onChange={e=>{setForm(e.target.value);setConfirmed(false);}}><option value="">Select</option>{forms.map(f=><option key={f.value} value={f.value}>{f.label}</option>)}<option value="new">Create independent Add/Edit metadata</option></select></Row>
          <Row label="Parent key"><span>{parent.name}.{parent.columns.find(c=>c.id===parent.metadata?.primaryKeyColumnId)?.name??'Missing'}</span></Row>
          <Row label="Related field"><span>{table.columns.find(c=>c.id===profile.dependencies.find(d=>d.Role==='EmptyValues')?.OwnerColumnID)?.label??'Missing'}</span></Row>
          {discriminator!==undefined&&<><Row label="Owner type field"><span>{table.columns.find(c=>c.id===discriminator)?.label??'Missing'}</span></Row><Row label="Owner type"><select className="select" aria-label="Registered owner type" value={entityValue} disabled={loading||saving} onChange={e=>{setEntity(e.target.value);setConfirmed(false);}}><option value="">Select active type</option>{entities.map(t=><option key={t.EntityTypeId} value={t.EntityTypeCode}>{t.EntityTypeName} ({t.EntityTypeCode})</option>)}</select></Row></>}
          <Row label="Form fields"><span>{profile.formColumnIds.map(id=>table.columns.find(c=>c.id===id)?.label??`#${id}`).join(', ')}</span></Row>
          {loading&&<p role="status">Checking registered grid and active owner types…</p>}
          {validation&&<p role="alert">{validation}</p>}
          <label className="drd-confirm"><input type="checkbox" checked={confirmed} disabled={!ready} onChange={e=>setConfirmed(e.target.checked)}/> Confirm relationship and register existing contract</label>
          <button className="btn sm primary wide" disabled={!ready||!confirmed} onClick={()=>void register()}>{saving?'Preparing…':'Register & link reusable SectionList'}</button>
          <p className="small muted">Final Save commits the metadata. Existing grid, runtime API, authored dependencies and menu settings are not replaced.</p>
        </>}
      </>}
      {error&&<p role="alert">{error}</p>}
      {catalog?.error&&<p role="alert">{catalog.error}</p>}
      <button className="btn sm" onClick={()=>{setRetry(n=>n+1);void catalog?.refresh();}}>Refresh registered metadata</button>
      {api.editGlobalTable&&<button className="btn sm" onClick={()=>api.editGlobalTable?.(table.id)}>Table metadata…</button>}
      {api.editGlobalTable&&<button className="btn sm" onClick={()=>api.editGlobalTable?.(parent.id)}>Parent table metadata…</button>}
    </Panel>
    <button className="btn sm wide" onClick={onAdvanced}>Advanced configuration</button>
  </>;
}
