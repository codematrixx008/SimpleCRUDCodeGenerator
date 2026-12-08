import type { DesignerPage } from '../models/designer/DesignerDocument';
import type { Doc } from '../types/model';
import { getDraftKey } from './draftService';
import { parseRelatedDraft, relatedDraftPending, type RelatedDraft, type RelatedMetadataKind } from '../model/relatedMetadataDraftState';
export type RelatedMetadataBlocker = {message:string; kind:RelatedMetadataKind; tableId:number; tableName:string; key:string; raw:string; draft?:RelatedDraft} | {message:string; kind:'storage'};
/** A separate global draft must not be silently ignored by a dependent save or generation. */
export function findRelatedMetadataBlocker(doc: Doc, catalog: readonly DesignerPage[] = [], allSelectable = false): RelatedMetadataBlocker | undefined {
  const ids=new Set<number>();
  for(const p of doc.pages){
    if(p.primaryTableId!=null)ids.add(p.primaryTableId);
    for(const t of p.tabs)if(t.tableId!=null)ids.add(t.tableId);
    for(const s of [...(p.sections??[]),...p.tabs.flatMap(t=>t.children.flatMap(c=>c.sections))]){
      if(s.gridSettings)for(const source of s.gridSettings.sources)ids.add(source.TableID);
      for(const c of s.controls)if(c.tableId!=null)ids.add(c.tableId);
    }
  }
  // Include committed dependencies that are not currently open in the canvas.
  const loaded=doc.persistence?.identities??{};
  const roots=new Set<number>();
  for(const p of doc.pages){
    const id=loaded[p.id]?.entityId;if(id!=null)roots.add(id);
    for(const v of [p.sectionComponent?.OwningModulePageID,p.sectionComponent?.AddEditDesignPageID])if(v!=null)roots.add(v);
    for(const s of [...(p.sections??[]),...p.tabs.flatMap(t=>t.children.flatMap(c=>c.sections))])
      for(const v of [s.relatedGrid?.ComponentDesignPageID,s.relatedGrid?.AddEditDesignPageID])if(v!=null)roots.add(v);
  }
  if(allSelectable)for(const p of catalog)roots.add(p.PageID);
  const visited=new Set<number>();
  for(const id of roots){
    if(visited.has(id))continue;visited.add(id);
    const p=catalog.find(x=>x.PageID===id);if(!p)continue;
    if(p.PrimaryTableID!=null)ids.add(p.PrimaryTableID);
    for(const v of [p.OwningModulePageID,p.AddEditDesignPageID])if(v!=null)roots.add(v);
    for(const n of p.Nodes??[]){
      if(n.GridTableID!=null)ids.add(n.GridTableID);
      for(const v of [n.ComponentDesignPageID,n.AddEditDesignPageID])if(v!=null)roots.add(v);
    }
  }
  try{
    for(const id of ids)for(const kind of ['table','columns'] as const){
      const key=getDraftKey(`${kind}:${id}`);
      const raw=localStorage.getItem(key);
      if(raw===null)continue;
      const tableName=doc.schemas.tables.tables.find(t=>t.id===id)?.name??String(id);
      const blocker={kind,tableId:id,tableName,key,raw,message:`Resolve pending global ${kind} metadata for ${tableName} before continuing.`};
      try {
        const draft=parseRelatedDraft(raw,kind,id);
        if(relatedDraftPending(draft))return {...blocker,draft};
      } catch {return {...blocker,message:`Global ${kind} metadata draft for ${tableName} is unreadable or has an invalid identity.`};}
    }
  }catch{return {kind:'storage',message:'Global metadata draft storage could not be verified. Resolve the storage problem before continuing.'};}
}
export function pendingRelatedMetadata(doc:Doc,catalog:readonly DesignerPage[]=[],allSelectable=false):string|undefined {
  return findRelatedMetadataBlocker(doc,catalog,allSelectable)?.message;
}
/** A different tab may have changed the draft while SQL readback was in flight. */
export function removeReviewedRelatedDraft(blocker:Exclude<RelatedMetadataBlocker,{kind:'storage'}>):void {
  if(localStorage.getItem(blocker.key)!==blocker.raw)throw Error('The global metadata draft changed during review. Cancel and retry.');
  localStorage.removeItem(blocker.key);
}

