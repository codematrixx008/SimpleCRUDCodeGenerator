import type { Doc } from '../types/model';
import { deserializeDesignerDocument } from './designerDocumentDeserializer';
import { serializeDesignerDocument } from './designerDocumentSerializer';
import { canonicalJson } from './designerCanonicalJson';

/** Local draft save does not make a document committed. Compare the working tree
 * with the last relational readback, excluding unrelated metadata editor state. */
export function hasPendingDesignerChanges(doc: Doc): boolean {
  if (doc.pendingPageDeletes?.length) return true;
  if (!doc.persistence) return doc.pages.length > 0;
  try {
    const committed = deserializeDesignerDocument(doc.persistence.committed, doc.schemas.tables);
    return canonicalJson(serializeDesignerDocument(committed)) !== canonicalJson(serializeDesignerDocument(doc)) ||
      doc.pages.some((page) => page.legacyConversion);
  } catch {
    // If metadata is incompatible, never claim that the working document is committed.
    return true;
  }
}

/** Per-root projection from the complete serialized working set. Shared definitions
 * and references are evaluated without inventing per-root temporary identities. */
export function pendingDesignerSummary(doc: Doc): {direct:Set<string>; affected:Set<string>} {
  const direct=new Set<string>(),affected=new Set<string>();
  const conservative=()=>({direct,affected:new Set(doc.pages.filter(p=>!direct.has(p.id)).map(p=>p.id))});
  if (!hasPendingDesignerChanges(doc)) return {direct,affected};
  if (!doc.persistence) return {direct:new Set(doc.pages.map(p=>p.id)),affected};
  try {
    const committed=deserializeDesignerDocument(doc.persistence.committed,doc.schemas.tables);
    const before=serializeDesignerDocument(committed),after=serializeDesignerDocument(doc);
    const project=(payload:ReturnType<typeof serializeDesignerDocument>,key:string)=>{
      const root=payload.AppLayoutMappings.find(r=>r.ClientKey===key && r.ParentLayoutID==null);
      if(!root)return null;
      const layouts=new Set<number>([root.LayoutID]);
      for(let i=0;i<payload.AppLayoutMappings.length;i++)for(const r of payload.AppLayoutMappings)if(r.ParentLayoutID!=null&&layouts.has(r.ParentLayoutID))layouts.add(r.LayoutID);
      // Root PositionIndex reflects the whole workspace, not a local page edit.
      const rows=payload.AppLayoutMappings.filter(r=>layouts.has(r.LayoutID)).map(r=>r.LayoutID===root.LayoutID?{...r,PositionIndex:0}:r);
      const tabs=new Set(rows.map(r=>r.TabID)),sections=new Set(rows.map(r=>r.SectionID));
      const parents=payload.AppTabs.Tabs.filter(r=>tabs.has(r.TabID)),child=payload.AppTabs.ChildTabs.filter(r=>tabs.has(r.TabID));
      const section=payload.AppSections.filter(r=>sections.has(r.SectionID));
      const gridIds=new Set([...parents,...child,...section].flatMap(r=>r.GridID===null?[]:[r.GridID]));
      const properties=payload.AppLayoutProperties.filter(r=>layouts.has(r.LayoutID));
      const refs=new Set(properties.flatMap(({Settings:s})=>[s.OwningModulePageID,s.AddEditDesignPageID,s.RelatedGrid?.ComponentDesignPageID,s.RelatedGrid?.AddEditDesignPageID].filter((x):x is number=>x!=null)));
      const page=payload.AppPages.find(p=>p.PageID===root.PageID);
      return {pageId:root.PageID,refs,owned:{page,rows,properties,tabs:parents,child,section,toolbar:payload.ToolbarActions.filter(r=>tabs.has(r.ChildTabId))},shared:{grids:payload.AppGrids.filter(r=>gridIds.has(r.GridID)),columns:payload.AppGridColumns.filter(r=>gridIds.has(r.GridID)),sources:payload.AppGridSources.filter(r=>gridIds.has(r.GridID))}};
    };
    const projects=new Map(doc.pages.map(p=>[p.id,{before:project(before,p.id),after:project(after,p.id)}]));
    for(const p of doc.pages){const x=projects.get(p.id)!;if(p.legacyConversion||canonicalJson(x.before?.owned??null)!==canonicalJson(x.after?.owned??null))direct.add(p.id);else if(canonicalJson(x.before?.shared??null)!==canonicalJson(x.after?.shared??null))affected.add(p.id);}
    // Propagate shared definition/related-form changes to transitive consumers.
    const dirtyIds=new Set<number>(doc.pendingPageDeletes??[]);
    for(let i=0;i<=doc.pages.length;i++){
      for(const [key,x] of projects)if((direct.has(key)||affected.has(key))&&x.after?.pageId!=null)dirtyIds.add(x.after.pageId);
      for(const [key,x] of projects)if(!direct.has(key)&&[...(x.after?.refs??[]),...(x.before?.refs??[])].some(id=>dirtyIds.has(id)))affected.add(key);
    }
    if(!direct.size&&!affected.size&&!doc.pendingPageDeletes?.length)return conservative();
    return {direct,affected};
  }catch{return conservative();}
}
export function pendingDesignerRoots(doc: Doc): Set<string> {
  const {direct,affected}=pendingDesignerSummary(doc);return new Set([...direct,...affected]);
}
