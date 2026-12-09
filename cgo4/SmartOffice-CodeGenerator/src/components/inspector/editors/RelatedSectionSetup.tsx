import { useEffect, useRef, useState } from 'react';
import type { LocateEntry, SectionNode } from '../../../types/model';
import type { EditorApi } from '../../../types/ui';
import { designerApi, type DesignerEntityType } from '../../../api/designerApi';
import { defaultSectionGridBinding, isParentDisplayColumn, type SectionGridDraft } from '../../../model/sectionGridBinding';
import { defaultFieldIds, draftSource, keyColumn, normalized, ownerCandidates, ownerIds, requiredField, suggestOwnerColumn, confirmedMappings, layoutsForPage, writableField, isSystemColumn } from '../../../model/relatedSectionSetup';
import { bundleNames, defaultChoice, designChoices, type DesignChoice } from '../../../model/relatedDesignPlan';
import { componentSnapshot, linkComponentPatch, type ComponentSnapshot } from '../../../model/relatedComponentLink';
import { localFormFields } from '../../../model/relatedDesignDraft';
import type { DesignerDocument } from '../../../models/designer/DesignerDocument';
import { Panel, Row } from '../shared';
import RelatedSectionFields from './RelatedSectionFields';
import SpecializedSectionRegistration from './SpecializedSectionRegistration';
import { suggestRegisteredEntityType } from '../../../model/registeredRelatedContract';

function savedFields(doc:DesignerDocument,id:number):number[]{return layoutsForPage(doc,id).filter(l=>l.LayoutType==='Control'&&l.ColumnID!=null).map(l=>l.ColumnID!);}
const message=(e:unknown)=>e instanceof Error?e.message:'Related design could not be prepared.';

/** No writes until Create / Link; Final Save remains the sole layout transaction. */
export default function RelatedSectionSetup({entry,api,tab,onFields,onAdvanced}:{entry:LocateEntry;api:EditorApi;tab:string;onFields:()=>void;onAdvanced:()=>void}){
  const section=entry.node as SectionNode;
  const parent=api.doc.schemas.tables.tables.find(t=>t.id===entry.page.primaryTableId);
  const table=api.doc.schemas.tables.tables.find(t=>t.id===section.gridSettings?.tableId);
  const catalog=api.relatedCatalog;
  const pages=catalog?.pages??[];
  const linked=!!(section.relatedGrid?.ComponentDesignPageID||section.relatedGrid?.componentDesignClientKey);
  const existing=linked||section.gridSettings?.gridId!=null&&section.gridSettings.executionMode!=='Specialized';
  const components=table?designChoices(api.doc,pages,table.id,'Component'):[];
  const owners=table?designChoices(api.doc,pages,table.id,'Page'):[];
  const forms=table?designChoices(api.doc,pages,table.id,'Popup'):[];
  const standard=table?.metadata?.isStandardGridSource===true;
  const hint=api.relatedHint?.sectionId===section.id?api.relatedHint.component:undefined;
  const [choice,setChoice]=useState<string|undefined>(hint);
  const selected=choice??defaultChoice(components,standard);
  const [owner,setOwner]=useState<string|undefined>();
  const [form,setForm]=useState<string|undefined>();
  const ownerChoice=owner??defaultChoice(owners,standard);
  const formChoice=form??defaultChoice(forms,standard);
  const [resolvedSnapshot,setSnapshot]=useState<{choice:string;definition?:import('../../../types/model').PageNode;value:ComponentSnapshot}>();
  const [error,setError]=useState('');
  const [retryVersion,setRetryVersion]=useState(0);
  const [busy,setBusy]=useState(false);
  const [loadingComponent,setLoadingComponent]=useState(false);
  const [entities,setEntities]=useState<DesignerEntityType[]>([]);
  const [entityError,setEntityError]=useState('');
  const [entityLoading,setEntityLoading]=useState(false);
  const [mapping,setMapping]=useState<SectionGridDraft>(()=>({...defaultSectionGridBinding(),ParentColumnID:parent&&keyColumn(parent)?.id,
    RelatedColumnID:parent&&table?suggestOwnerColumn(parent,table):undefined,...section.relatedGrid}));
  const [confirmed,setConfirmed]=useState(false);
  const [chosenGrid,setChosenGrid]=useState<number[]|undefined>();
  const [chosenForm,setChosenForm]=useState<number[]|undefined>();
  const [savedForm,setSavedForm]=useState<{pageId:number;fields:number[]}>();
  const [savedFormBusy,setSavedFormBusy]=useState(false);
  const [sharedForm,setSharedForm]=useState<{snapshot:ComponentSnapshot;fields:number[]}>();
  const [sharedFormBusy,setSharedFormBusy]=useState(false);
  const [sharedFormError,setSharedFormError]=useState('');
  const current=useRef(api.doc);current.current=api.doc;
  const latest=useRef(api);latest.current=api;
  const active=useRef(true);
  const creating=useRef(false);
  useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
  const selectedRef=components.find(c=>c.value===selected);
  const selectedRefId=selectedRef?.pageId;
  const selectedRefKey=selectedRef?.clientKey;
  const localDefinition=selectedRefKey?api.doc.pages.find(p=>p.id===selectedRefKey):undefined;
  const snapshot=resolvedSnapshot?.choice===selected&&resolvedSnapshot.definition===localDefinition?resolvedSnapshot.value:undefined;
  useEffect(()=>{
    let valid=true;setSnapshot(undefined);setError('');setConfirmed(false);
    if(existing||!selectedRef){setLoadingComponent(false);return;}
    const run=async()=>{setLoadingComponent(true);try{
      const data=selectedRef.pageId?await designerApi.load(selectedRef.pageId):undefined;
      const next=componentSnapshot(current.current,selectedRef,data);
      if(!valid)return;
      if(section.gridSettings?.gridId!=null && next.grid.gridId!==section.gridSettings.gridId)throw Error('The component uses a different registered GridID. Select a compatible definition.');
      setSnapshot({choice:selected,definition:localDefinition,value:next});
      const declared=next.definition.Dependencies?.find(d=>d.Role==='EmptyValues');
      const prior=parent&&table?confirmedMappings(current.current,parent.id,table.id).filter(b=>!declared||b.RelatedColumnID===declared.OwnerColumnID&&b.OwnerTypeBinding?.RelatedColumnID===declared.OwnerTypeColumnID):[];
      setMapping(old=>({...old,RelatedColumnID:declared?.OwnerColumnID??(prior.length===1?prior[0].RelatedColumnID:old.RelatedColumnID),
        OwnerTypeBinding:declared?.OwnerTypeColumnID?{RelatedColumnID:declared.OwnerTypeColumnID,EntityTypeCode:old.OwnerTypeBinding?.RelatedColumnID===declared.OwnerTypeColumnID?old.OwnerTypeBinding?.EntityTypeCode??'':prior.length===1?prior[0].OwnerTypeBinding?.EntityTypeCode??'':''}:!declared&&prior.length===1?prior[0].OwnerTypeBinding:undefined}));
    }catch(e){if(valid)setError(message(e));}finally{if(valid)setLoadingComponent(false);}};
    void run();return()=>{valid=false;};
  },[selected,selectedRefId,selectedRefKey,localDefinition,existing,catalog?.pages,parent,table,retryVersion]); // revalidate on catalog or metadata refresh
  useEffect(()=>{
    setEntities([]);setEntityError('');setEntityLoading(false);
    if(!mapping.OwnerTypeBinding)return;
    let valid=true;setEntityLoading(true);designerApi.entityTypes().then(rows=>{if(valid){setEntities(rows);setMapping(old=>old.OwnerTypeBinding&&!old.OwnerTypeBinding.EntityTypeCode&&parent?{...old,OwnerTypeBinding:{...old.OwnerTypeBinding,EntityTypeCode:suggestRegisteredEntityType(parent,rows)}}:old);}}).catch(()=>{if(valid)setEntityError('Entity types could not be loaded.');}).finally(()=>{if(valid)setEntityLoading(false);});return()=>{valid=false;};
  },[!!mapping.OwnerTypeBinding,retryVersion]);
  const formRef=forms.find(c=>c.value===formChoice);
  const savedFormFields=savedForm?.pageId===formRef?.pageId?savedForm?.fields??[]:[];
  const savedFormReady=selected!=='new'||!formRef?.pageId||savedForm?.pageId===formRef.pageId;
  useEffect(()=>{
    let valid=true;setSavedForm(undefined);setSavedFormBusy(false);
    if(existing||selected!=='new'||!formRef?.pageId)return;
    setSavedFormBusy(true);designerApi.load(formRef.pageId).then(data=>{if(valid)setSavedForm({pageId:formRef.pageId!,fields:savedFields(data,formRef.pageId!)});}).catch(e=>{if(valid)setError(message(e));}).finally(()=>{if(valid)setSavedFormBusy(false);});return()=>{valid=false;};
  },[formRef?.pageId,existing,selected,retryVersion]);
  const sharedFormId=snapshot?.definition.AddEditDesignPageID;
  const sharedFormKey=snapshot?.definition.addEditClientKey;
  const sharedFormLocal=api.doc.pages.find(p=>p.id===sharedFormKey||sharedFormId!=null&&api.doc.persistence?.identities[p.id]?.entityId===sharedFormId);
  const sharedFormFields=sharedFormLocal?localFormFields(sharedFormLocal):sharedForm?.snapshot===snapshot?sharedForm?.fields??[]:[];
  const sharedFormReady=sharedFormId==null||!!sharedFormLocal||sharedForm?.snapshot===snapshot;
  useEffect(()=>{
    let valid=true;setSharedForm(undefined);setSharedFormError('');setSharedFormBusy(false);
    if(!snapshot||existing)return;
    if(sharedFormLocal)return;
    if(sharedFormId==null)return;
    setSharedFormBusy(true);designerApi.load(sharedFormId).then(data=>{
      if(valid)setSharedForm({snapshot,fields:savedFields(data,sharedFormId)});
    }).catch(e=>{if(valid)setSharedFormError(message(e));}).finally(()=>{if(valid)setSharedFormBusy(false);});
    return()=>{valid=false;};
  },[snapshot,existing,sharedFormLocal,sharedFormId,retryVersion]);
  const changeMapping=(patch:Partial<SectionGridDraft>)=>{setMapping(old=>({...old,...patch}));setConfirmed(false);setChosenGrid(undefined);setChosenForm(undefined);};
  const defaults=table?defaultFieldIds(table,mapping):{grid:[],form:[]};
  const boundOwners=ownerIds(mapping);
  const gridFields=(chosenGrid??defaults.grid).filter(id=>table?.columns.some(c=>c.id===id&&!boundOwners.has(id)&&!isSystemColumn(table,c)&&c.metadata?.isHidden!==true));
  const formFields=formChoice==='none'?[]:formChoice==='new'? [...new Set([...(chosenForm??defaults.form),...(table?.columns.filter(c=>requiredField(table,c)&&!boundOwners.has(c.id)).map(c=>c.id)??[])])].filter(id=>table?.columns.some(c=>c.id===id&&!boundOwners.has(id)&&writableField(table,c))) : formRef?.clientKey?localFormFields(api.doc.pages.find(p=>p.id===formRef.clientKey)):savedFormFields;
  const declared=snapshot?.definition.Dependencies?.find(d=>d.Role==='EmptyValues');
  const specialized=snapshot?.grid.executionMode==='Specialized';
  const names=table?bundleNames(api.doc,pages,table):undefined;
  const create=async()=>{
    if(!parent||!table||creating.current||busy||!confirmed||sharedFormBusy||sharedFormError||!sharedFormReady||!savedFormReady||catalog?.loading||catalog?.error)return;
    const before=current.current;
    creating.current=true;setBusy(true);setError('');
    try{
      if(mapping.OwnerTypeBinding&&(entityLoading||entityError||!entities.some(e=>e.EntityTypeCode===mapping.OwnerTypeBinding!.EntityTypeCode)))throw Error('Select a registered entity type.');
      const chosenOwner=owners.find(c=>c.value===ownerChoice);
      let ownerFields:readonly number[]|undefined;
      if(selected==='new'&&chosenOwner?.pageId) ownerFields=savedFields(await designerApi.load(chosenOwner.pageId),chosenOwner.pageId);
      if(!active.current||current.current!==before||latest.current.relatedCatalog?.loading||latest.current.relatedCatalog?.error||latest.current.relatedCatalog?.pages!==catalog?.pages)throw Error('Designer changed during setup. Review the current fields and retry.');
      if(selected!=='new'&&!snapshot)throw Error('Select a verified compatible component.');
      const readOnly=selected==='new'?formChoice==='none':!!snapshot&&!snapshot.definition.AddEditDesignPageID&&!snapshot.definition.addEditClientKey;
      const actualBinding=readOnly?{...mapping,AllowAdd:false,AllowEdit:false,AllowDelete:false}:mapping;
      if(snapshot)linkComponentPatch(parent,table,actualBinding,snapshot,confirmedMappings(before,parent.id,table.id).some(b=>b.RelatedColumnID===mapping.RelatedColumnID&&!b.OwnerTypeBinding));
      const ok=latest.current.createRelatedBundle?.({sectionId:section.id,tableId:table.id,binding:actualBinding,gridFields,formFields,owner:ownerChoice,form:formChoice,
        component:selected==='new'?undefined:snapshot,ownerFields,existingFormFields:savedFormFields});
      if(!ok)setError('Design was not changed. Review the validation message and configuration.');
    }catch(e){if(active.current)setError(message(e));}finally{creating.current=false;if(active.current)setBusy(false);}
  };
  if(parent&&table&&!standard&&!linked&&!components.length&&!catalog?.loading&&!catalog?.error)return <SpecializedSectionRegistration key={section.id+':'+table.id} entry={entry} api={api} parent={parent} table={table} onAdvanced={onAdvanced}/>;
  if(!parent)return <Panel title="Related records"><p role="alert">Assign a registered primary table to the host first.</p></Panel>;
  if(existing)return <Panel title="Related records">
    <Row label="Table"><span>{table?.name??'Unknown'}</span></Row><Row label="GridID"><span>{section.gridSettings?.gridId??'Allocated on Final Save'}</span></Row>
    {linked?<><p className="small">Shared component. Edit its canonical Grid and Add/Edit definition; placement settings remain local.</p>
      <button className="btn sm wide" type="button" onClick={()=>api.openRelatedDesign?.(section.id,section.relatedGrid?.componentDesignClientKey,section.relatedGrid?.ComponentDesignPageID)}>Open shared SectionList</button>
      {(section.relatedGrid?.designClientKey||section.relatedGrid?.AddEditDesignPageID)&&<button className="btn sm wide" type="button" onClick={()=>api.openRelatedDesign?.(section.id,section.relatedGrid?.designClientKey,section.relatedGrid?.AddEditDesignPageID)}>Open Add/Edit form</button>}
      <button className="btn sm primary wide" type="button" onClick={()=>api.generateHostRelated?.(section.id)}>Generate host + related</button></>:<p className="small">Existing registered grid. Its settings are protected from automatic replacement.</p>}
    <button className="btn sm wide" type="button" onClick={onAdvanced}>Advanced configuration</button>
  </Panel>;
  const choices=(rows:DesignChoice[],value:string,onChange:(s:string)=>void,label:string,newAllowed:boolean,readOnlyAllowed=false)=><select className="select" aria-label={label} value={value} disabled={busy} onChange={e=>{onChange(e.target.value);setConfirmed(false);}}><option value="">Select…</option>{rows.map(r=><option key={r.value} value={r.value}>{r.label}</option>)}{newAllowed&&<option value="new">Create new</option>}{readOnlyAllowed&&<option value="none">Read-only (no form)</option>}</select>;
  return <div className="drd-setup" aria-busy={busy||loadingComponent||savedFormBusy||sharedFormBusy}><fieldset disabled={busy} className="drd-setup-fields">
    {tab==='Setup'&&<><Panel title="Data source">
      <Row label="Table"><select className="select" aria-label="Related table" value={table?.id??''} disabled={busy} onChange={e=>{
        const next=api.doc.schemas.tables.tables.find(t=>t.id===Number(e.target.value));if(!next)return;
        if(section.gridSettings&&section.gridSettings.tableId!==next.id&&!window.confirm('Replace this incomplete section setup?'))return;
        api.update(section.id,draftSource(next,parent));
      }}><option value="">Select related table</option>{api.doc.schemas.tables.tables.filter(t=>t.id!==parent.id).map(t=><option key={t.id} value={t.id}>{t.metadata?.tableLabel||t.name}</option>)}</select></Row>
      {table&&<><Row label="Execution"><span>{standard?'Standard eligible':'Registered specialized contract required'}</span></Row><Row label="Primary key"><span>{keyColumn(table)?.label??'Not registered'}</span></Row>{api.editGlobalTable&&<button className="btn sm" type="button" onClick={()=>api.editGlobalTable?.(table.id)}>Table metadata…</button>}</>}
    </Panel>
    {table&&<><Panel title="Component & form">
      {catalog?.loading?<p role="status">Loading designs…</p>:catalog?.error?<><p role="alert">{catalog.error}</p><button className="btn sm" onClick={()=>void catalog.refresh()}>Retry</button></>:<>
      <Row label="SectionList">{choices(components,selected,setChoice,'Reusable SectionList',standard)}</Row>
      {selected==='new'&&<><Row label="Module">{choices(owners,ownerChoice,setOwner,'Owning module',owners.length===0&&standard)}</Row><Row label="Add/Edit">{choices(forms,formChoice,setForm,'Add/Edit design',standard,standard)}</Row><p className="small muted">{names?.componentName} · {ownerChoice==='new'?'New module (menu visible)':'Existing module unchanged'} · {formChoice==='new'?names?.form:formChoice==='none'?'Read-only (no form)':'Reuse selected form'}</p></>}
      {snapshot&&<p className="small muted">Reuse {snapshot.definition.ComponentName}{!snapshot.definition.AddEditDesignPageID&&!snapshot.definition.addEditClientKey?' (read-only)':''} · Grid {snapshot.grid.gridId??'draft'} · {snapshot.grid.executionMode??'Standard'}</p>}
      {!standard&&!components.length&&<p role="alert">No declared reusable component found. Configure the existing registered execution contract in Advanced; no new specialized grid or route will be invented.</p>}
      </>}
    </Panel>
    <Panel title="Relationship">
      <Row label="Parent key"><span>{parent.name}.{keyColumn(parent)?.name??'Missing'}</span></Row>
      <Row label="Mode"><select className="select" aria-label="Relationship type" disabled={busy||!!declared} value={mapping.OwnerTypeBinding?'entity':'direct'} onChange={e=>changeMapping({OwnerTypeBinding:e.target.value==='entity'?{RelatedColumnID:0,EntityTypeCode:''}:undefined})}><option value="direct">One-to-many</option><option value="entity">Entity-based</option></select></Row>
      <Row label="Related field"><select className="select" aria-label="Related owner field" value={mapping.RelatedColumnID??''} disabled={busy||!!declared} onChange={e=>changeMapping({RelatedColumnID:Number(e.target.value)||undefined})}><option value="">Select field</option>{ownerCandidates(parent,table,specialized&&!!mapping.OwnerTypeBinding).map(c=><option key={c.id} value={c.id}>{c.label}{c.id===suggestOwnerColumn(parent,table)?' (suggested)':''}</option>)}</select></Row>
      {mapping.OwnerTypeBinding&&<><Row label="Type field"><select className="select" aria-label="Owner type field" disabled={busy||!!declared} value={mapping.OwnerTypeBinding.RelatedColumnID||''} onChange={e=>changeMapping({OwnerTypeBinding:{...mapping.OwnerTypeBinding!,RelatedColumnID:Number(e.target.value)}})}><option value="">Select field</option>{table.columns.filter(c=>c.id!==mapping.RelatedColumnID&&c.metadata?.sqlDataType?.toLowerCase()==='int').map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></Row><Row label="Entity type"><select className="select" aria-label="Entity type" disabled={entityLoading||!!entityError} value={mapping.OwnerTypeBinding.EntityTypeCode} onChange={e=>changeMapping({OwnerTypeBinding:{...mapping.OwnerTypeBinding!,EntityTypeCode:e.target.value}})}><option value="">Select registered type</option>{entities.map(e=><option key={e.EntityTypeId} value={e.EntityTypeCode}>{e.EntityTypeName} ({e.EntityTypeCode})</option>)}</select></Row>{entityError&&<p role="alert">{entityError}</p>}</>}
      {snapshot?.definition.Dependencies?.length&&<Row label="Parent display"><select className="select" aria-label="Parent display field" value={mapping.ParentDisplayColumnID??''} onChange={e=>changeMapping({ParentDisplayColumnID:Number(e.target.value)||undefined})}><option value="">None</option>{parent.columns.filter(isParentDisplayColumn).map(c=><option key={c.id} value={c.id}>{c.label}</option>)}</select></Row>}
      <label className="drd-confirm"><input type="checkbox" checked={confirmed} disabled={!mapping.RelatedColumnID||loadingComponent||busy||(selected!=='new'&&!snapshot)||!!mapping.OwnerTypeBinding&&(entityLoading||!!entityError||!entities.some(e=>e.EntityTypeCode===mapping.OwnerTypeBinding!.EntityTypeCode))} onChange={e=>setConfirmed(e.target.checked)}/> Confirm relationship</label>
    </Panel><button className="btn sm primary wide" type="button" disabled={!confirmed||busy||loadingComponent||(selected!=='new'&&!snapshot)} onClick={onFields}>Select fields →</button></> }</>}
    {tab==='Fields'&&table&&(selected==='new'?<RelatedSectionFields table={table} binding={mapping} grid={gridFields} form={formFields} onGrid={setChosenGrid} onForm={setChosenForm} formLocked={formChoice!=='new'} onEdit={api.editGlobalColumn?id=>api.editGlobalColumn?.(table.id,id):undefined}/>:<Panel title="Shared fields"><p>Reuse the canonical Grid and Add/Edit form without changing their shared definitions.</p>{sharedFormBusy&&<p role="status">Loading canonical form…</p>}{sharedFormError&&<p role="alert">{sharedFormError}</p>}{snapshot&&<RelatedSectionFields table={table} binding={mapping} grid={snapshot.grid.columns.filter(c=>!c.IsHidden).map(c=>c.ColumnID)} form={sharedFormFields} readOnly onGrid={()=>{}} onForm={()=>{}} onEdit={api.editGlobalColumn?id=>api.editGlobalColumn?.(table.id,id):undefined}/>}</Panel>)}
    {tab==='Fields'&&!table&&<p>Select the related table in Setup.</p>}
    {table&&<button type="button" className="btn sm primary wide" disabled={!confirmed||busy||loadingComponent||savedFormBusy||!savedFormReady||sharedFormBusy||!sharedFormReady||!!sharedFormError||catalog?.loading||!!catalog?.error||!selected||(selected==='new'?(!standard||!ownerChoice||!formChoice):!snapshot)} onClick={()=>void create()}>{busy?'Preparing…':selected==='new'?'Create related design':'Link reusable component'}</button>}
    {error&&<p className="error-box" role="alert">{error}</p>}
    {(error||sharedFormError||entityError)&&<button className="btn sm wide" type="button" onClick={()=>{setConfirmed(false);setError('');setRetryVersion(n=>n+1);}}>Retry configuration</button>}
    <button className="btn sm wide" type="button" onClick={onAdvanced}>Advanced configuration</button>
  </fieldset></div>;
}
