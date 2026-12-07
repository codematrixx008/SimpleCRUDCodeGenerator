import { useState, useRef } from 'react';
import type { MetadataCatalog } from '../services/metadataService';
import { loadMetadataCatalog } from '../services/metadataService';
import type { AppColumn } from '../models/AppColumn';
import Modal from '../components/ui/Modal';
import { Field, Section } from '../workspace/WorkspaceControls';
import { useEditableDocument } from './useEditableDocument';
import { appColumnsApi } from '../api/appColumnsApi';
import { getColumnChanges } from '../model/metadataChanges';
import { columnTabs, type ColumnTab } from '../model/columnProperties';
import { upgradeColumnDraft } from '../model/validationRules';
import { isIncludedInForm } from '../model/databaseMetadata';
import { controlTypes, dataTypes } from './columnOptions';
import { DetailTabs } from './DetailTabs';
import { ControlProperties, DataSource, Formatting } from './ColumnPropertyTabs';
import { SqlColumnProperties } from './SqlColumnProperties';
import { ValidationEditor } from './ValidationEditor';
import { getApiFailure } from '../util/httpClient';

interface Props{catalog:MetadataCatalog;tableId:number;columnId:number;onCommit:(catalog:MetadataCatalog)=>void;onClose:()=>void}
/** Reuse the same table-scoped draft, conflict token and existing property editors as Metadata Management. */
export default function EmbeddedColumnProperties({catalog,tableId,columnId,onCommit,onClose}:Props){
  const [selected,setSelected]=useState(columnId);
  const [tab,setTab]=useState<ColumnTab>('General');
  const [reconciling,setReconciling]=useState(false);
  const [error,setError]=useState('');
  const attempted=useRef(false);
  const initial=catalog.columns.filter(c=>c.tableId===tableId).sort((a,b)=>a.columnId-b.columnId);
  const draft=useEditableDocument(`columns:${tableId}`,initial,async(original,value)=>{
    const changes=getColumnChanges(original,value);
    // A staged new registration belongs to the existing full metadata screen, not this quick editor.
    if(changes.some(c=>!c.original||c.value.tableId!==tableId||c.original.columnId!==c.value.columnId))throw Error('Finish new column registration in Metadata Management first.');
    if(!changes.length)return value;
    attempted.current=true;
    const saved=await appColumnsApi.saveByTableId(tableId,changes);
    const next={...catalog,columns:[...catalog.columns.filter(c=>!saved.some(s=>s.tableId===c.tableId&&s.columnId===c.columnId)),...saved]};
    onCommit(next);attempted.current=false;
    return value.map(c=>saved.find(s=>s.columnId===c.columnId)??c);
  },snapshot=>upgradeColumnDraft(snapshot,initial),false);
  const target=draft.value.find(c=>c.columnId===selected);
  const patch=(value:Partial<AppColumn>)=>draft.setValue(old=>old.map(c=>c.columnId===selected?{...c,...value}:c));
  const changes=getColumnChanges(draft.original,draft.value);
  const registration=changes.some(c=>!c.original);
  const busy=draft.busy||reconciling;
  const close=async()=>{
    if(busy)return;
    if(draft.pending&&!window.confirm('Discard all unsaved global column metadata changes for this table? The Designer layout draft will be retained.'))return;
    // An interrupted response can have committed. Re-read before allowing a dependent generation.
    if(attempted.current||draft.pending){setReconciling(true);setError('');try{onCommit(await loadMetadataCatalog());attempted.current=false;}catch(e){setError(getApiFailure(e).message);setReconciling(false);return;}setReconciling(false);}
    if(draft.pending&&!draft.reset())return;
    onClose();
  };
  const save=()=>{
    if(busy||!draft.pending||registration)return;
    if(!window.confirm(`Save ${changes.length} changed global column(s)? All designs using these columns may be affected. Layout Undo will not undo this database save.`))return;
    // Retain exact original/value bytes before writing, using the existing draft key.
    if(draft.saveDraft())void draft.finalSave();
  };
  const tabs=target?columnTabs(target):['General' as const];
  const active=tabs.includes(tab)?tab:'General';
  const props=target?{column:target,columns:draft.value,catalog,onChange:patch}:undefined;
  return <Modal labelId="drd-global-column-title" wide className="drd-global-modal" onClose={()=>void close()}>
    <div className="modal-head"><h3 id="drd-global-column-title">Global column metadata — {catalog.tables.find(t=>t.tableId===tableId)?.tableName}</h3></div>
    <div className="dialog-body ws-content"><p className="small">Global metadata affects every design using the column. It is saved separately from Designer Final Save.</p>
      {draft.pending&&<p role="status">{changes.length} pending global column change(s){registration?' including a staged registration — use Metadata Management for registration.':''}.</p>}
      {draft.error&&<p role="alert" className="ws-error">{draft.error}</p>}{error&&<p role="alert" className="ws-error">{error}</p>}{draft.message&&<p role="status">{draft.message}</p>}
      <fieldset className="ws-edit" disabled={busy||registration}>
        <label className="ws-inline">Column <select aria-label="Global column" value={selected} onChange={e=>{setSelected(Number(e.target.value));setTab('General');}}>{draft.value.filter(c=>c.columnId>0).map(c=><option key={c.columnId} value={c.columnId}>{c.columnName}</option>)}</select></label>
        <DetailTabs tabs={tabs} active={active} onChange={setTab}/>
        {target&&props&&<div role="tabpanel" id={`column-panel-${active.toLowerCase().replace(/ /g,'-')}`} aria-labelledby={`column-tab-${active.toLowerCase().replace(/ /g,'-')}`}>
          {active==='Control Properties'?<ControlProperties {...props}/>:active==='Data Source'?<DataSource {...props}/>:active==='Formatting'?<Formatting {...props}/>:active==='Validation'?<ValidationEditor {...props}/>:<div className="ws-sections">
            <div className="ws-section-stack"><Section title="Basic"><Field label="Column Name"><input readOnly value={target.columnName}/></Field><Field label="Column ID"><input readOnly value={target.columnId}/></Field><Field label="Property Name"><input value={target.fieldName??''} maxLength={128} onChange={e=>patch({fieldName:e.target.value||null})}/></Field><Field label="Label"><input value={target.columnHeader??''} maxLength={150} onChange={e=>patch({columnHeader:e.target.value||null})}/></Field><Field label="Control Type"><select value={target.controlType??''} onChange={e=>patch({controlType:e.target.value||null})}><option value="">None</option>{target.controlType&&!Object.prototype.hasOwnProperty.call(controlTypes,target.controlType)&&<option value={target.controlType}>{target.controlType}</option>}{Object.entries(target.choiceGroupId?{DRP:'Dropdown',CMB:'Combobox'}:controlTypes).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></Field></Section>
            <Section title="Form settings">{([['isRequired','Required'],['isReadOnly','Read Only'],['isHidden','Hidden'],['includedInForm','Include in Form']] as const).map(([key,label])=><label key={key} className="ws-inline"><input type="checkbox" checked={key==='includedInForm'?isIncludedInForm(target):target[key]===true} onChange={e=>patch({[key]:e.target.checked})}/> {label}</label>)}</Section></div>
            <div className="ws-section-stack"><Section title="Data Type"><Field label="Data Type"><select value={target.dataType} onChange={e=>patch({dataType:e.target.value})}>{!dataTypes.includes(target.dataType)&&<option>{target.dataType}</option>}{dataTypes.map(t=><option key={t}>{t}</option>)}</select></Field><Field label="Length"><input type="number" min={0} value={target.length??''} onChange={e=>patch({length:e.target.value===''?null:Number(e.target.value)})}/></Field><Field label="Precision"><input type="number" min={0} value={target.precision??''} onChange={e=>patch({precision:e.target.value===''?null:Number(e.target.value)})}/></Field></Section><SqlColumnProperties column={target} onChange={patch}/></div>
          </div>}
        </div>}
      </fieldset>
    </div>
    <div className="modal-foot"><button type="button" className="btn" disabled={busy} onClick={()=>void close()}>Back to Designer</button><button type="button" className="btn primary" disabled={busy||!draft.pending||registration} onClick={save}>{busy?'Working…':'Save Column Metadata'}</button></div>
  </Modal>;
}
