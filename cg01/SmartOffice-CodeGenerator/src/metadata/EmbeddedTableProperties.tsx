import { useState,useRef } from 'react';
import type { MetadataCatalog } from '../services/metadataService';
import { loadMetadataCatalog } from '../services/metadataService';
import type { AppTable } from '../models/AppTable';
import Modal from '../components/ui/Modal';
import { Field,Section } from '../workspace/WorkspaceControls';
import { appTablesApi } from '../api/appTablesApi';
import { emptyColumn } from './columnOptions';
import { useEditableDocument } from './useEditableDocument';
import { getApiFailure } from '../util/httpClient';

export default function EmbeddedTableProperties({catalog,tableId,onCommit,onClose}:{catalog:MetadataCatalog;tableId:number;onCommit:(catalog:MetadataCatalog)=>void;onClose:()=>void}){
  const table=catalog.tables.find(t=>t.tableId===tableId)!;
  const [reconciling,setReconciling]=useState(false);
  const [error,setError]=useState('');
  const attempted=useRef(false);
  const draft=useEditableDocument(`table:${tableId}`,{table,primaryColumn:emptyColumn(tableId)},async(original,value)=>{
    attempted.current=true;
    const saved=await appTablesApi.update({original:original.table,value:value.table});
    onCommit({...catalog,tables:catalog.tables.map(t=>t.tableId===tableId?saved:t)});attempted.current=false;
    return {...value,table:saved};
  },undefined,false);
  const value=draft.value.table;
  const patch=(change:Partial<AppTable>)=>draft.setValue(old=>({...old,table:{...old.table,...change}}));
  const busy=draft.busy||reconciling;
  const close=async()=>{
    if(busy||draft.pending&&!window.confirm('Discard unsaved global table changes?'))return;
    if(attempted.current||draft.pending){setReconciling(true);try{onCommit(await loadMetadataCatalog());attempted.current=false;}catch(e){setError(getApiFailure(e).message);setReconciling(false);return;}setReconciling(false);}
    if(draft.pending&&!draft.reset())return;
    onClose();
  };
  const save=()=>{if(!busy&&draft.pending&&window.confirm('Save global AppTables settings? All designs using this table may be affected.')&&draft.saveDraft())void draft.finalSave();};
  return <Modal labelId="drd-global-table-title" wide onClose={()=>void close()}>
    <div className="modal-head"><h3 id="drd-global-table-title">Global table metadata — {table.tableName}</h3></div>
    <div className="dialog-body ws-content"><p className="small">Existing registered table only. No physical DDL or new relationship metadata is created.</p>
      {(draft.error||error)&&<p role="alert">{draft.error||error}</p>}{draft.message&&<p role="status">{draft.message}</p>}
      <fieldset className="ws-edit" disabled={busy}><Section title="General"><Field label="Table ID"><input readOnly value={value.tableId}/></Field><Field label="Table Name"><input readOnly value={value.tableName}/></Field><Field label="Primary Key Column ID"><input readOnly value={value.primaryKeyColumnId}/></Field><Field label="Table Label"><input value={value.tableLabel} maxLength={100} onChange={e=>patch({tableLabel:e.target.value})}/></Field><Field label="Soft Delete Column"><input value={value.softDeleteColumnName??''} maxLength={128} onChange={e=>patch({softDeleteColumnName:e.target.value||null})}/></Field><Field label="Standard Grid Source"><input type="checkbox" checked={value.isStandardGridSource===true} onChange={e=>patch({isStandardGridSource:e.target.checked})}/></Field></Section></fieldset>
    </div><div className="modal-foot"><button type="button" className="btn" disabled={busy} onClick={()=>void close()}>Back to Designer</button><button type="button" className="btn primary" disabled={busy||!draft.pending} onClick={save}>Save Table Metadata</button></div>
  </Modal>;
}
