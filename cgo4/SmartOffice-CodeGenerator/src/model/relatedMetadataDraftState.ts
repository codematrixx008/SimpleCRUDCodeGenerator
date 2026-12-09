import { sameDocument } from './metadataChanges';
import type { AppColumn } from '../models/AppColumn';
import type { AppTable } from '../models/AppTable';

export type RelatedMetadataKind = 'table' | 'columns';
type TableDraft = {table: AppTable; primaryColumn: AppColumn};
type Snapshot<T> = {original:T; value:T};
export type RelatedDraft = {kind:'table';snapshot:Snapshot<TableDraft>} | {kind:'columns';snapshot:Snapshot<AppColumn[]>};
const record = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const validColumn = (v:unknown, id:number): v is AppColumn => record(v) && v.tableId===id && typeof v.columnId==='number' && Number.isSafeInteger(v.columnId) && v.columnId>=0 && typeof v.columnName==='string' && typeof v.dataType==='string' && v.choiceGroup==null;
const validColumns = (v:unknown,id:number): v is AppColumn[] => Array.isArray(v) && v.every(c=>validColumn(c,id)) && new Set(v.map(c=>c.columnId)).size===v.length;
const validTable = (v:unknown,id:number): v is TableDraft => record(v) && record(v.table) && v.table.tableId===id && typeof v.table.tableName==='string' && record(v.primaryColumn);

/** Fail closed on unreadable/wrong-table drafts. Preserve original bytes for explicit resolution. */
export function parseRelatedDraft(raw:string, kind:RelatedMetadataKind, id:number):RelatedDraft {
  const value:unknown=JSON.parse(raw);
  if(!record(value))throw Error('Invalid metadata draft');
  if(kind==='columns'&&validColumns(value.original,id)&&validColumns(value.value,id))return {kind,snapshot:{original:value.original,value:value.value}};
  if(kind==='table'&&validTable(value.original,id)&&validTable(value.value,id))return {kind,snapshot:{original:value.original,value:value.value}};
  throw Error('Invalid metadata draft identity or shape');
}
const sorted = (rows:AppColumn[])=>[...rows].sort((a,b)=>a.columnId-b.columnId);
export function relatedDraftPending(draft:RelatedDraft):boolean {
  if(draft.kind==='columns')return !sameDocument(sorted(draft.snapshot.original),sorted(draft.snapshot.value));
  // Primary-column staging belongs to new table registration, not an existing AppTables edit.
  return !sameDocument(draft.snapshot.original,draft.snapshot.value);
}
/** Exact fresh readback of the intended changed rows only. Never infer a delete from missing rows. */
export function relatedDraftAlreadyCommitted(draft:RelatedDraft,tables:AppTable[],columns:AppColumn[]):boolean {
  if(draft.kind==='table'){
    const {original,value}=draft.snapshot;
    return sameDocument(original.primaryColumn,value.primaryColumn)&&sameDocument(tables.find(t=>t.tableId===value.table.tableId),value.table);
  }
  const {original,value}=draft.snapshot;
  if(original.some(c=>!value.some(v=>v.columnId===c.columnId)))return false;
  const changes=value.filter(c=>!sameDocument(original.find(o=>o.columnId===c.columnId),c));
  return changes.every(c=>c.columnId>0&&sameDocument(columns.find(v=>v.tableId===c.tableId&&v.columnId===c.columnId),c));
}
