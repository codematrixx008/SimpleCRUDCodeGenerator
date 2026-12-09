import type { DesignerPage } from '../models/designer/DesignerDocument';
import type { Doc, PageNode } from '../types/model';

export interface DesignUsage {
  key: string; label: string; role: 'SectionList'|'Add/Edit'|'Owning module';
  nodeKind?: 'Page'|'Section'; clientKey?: string; pageId?: number; layoutId?: number;
}
/** Loaded draft pages override catalog projections, including removed placements.
 * References on unloaded pages remain visible and protect their definitions. */
export function relatedDesignUsages(doc: Doc, catalog: readonly DesignerPage[], target: PageNode): DesignUsage[] {
  const ids=doc.persistence?.identities??{};
  const targetId=ids[target.id]?.entityId;
  const loaded=new Set(doc.pages.map(p=>ids[p.id]?.entityId).filter(id=>id!=null));
  const deleted=new Set(doc.pendingPageDeletes??[]);
  const matches=(key?:string,id?:number|null)=>key===target.id || targetId!=null&&id===targetId;
  const componentFor=(key?:string,id?:number|null)=>doc.pages.find(p=>p.id===key||id!=null&&ids[p.id]?.entityId===id);
  const savedComponent=(id?:number|null)=>id==null?undefined:catalog.find(p=>p.PageID===id);
  const out:DesignUsage[]=[];
  for(const page of doc.pages){
    if(page.id===target.id)continue;
    const pageId=ids[page.id]?.entityId;
    const add=(clientKey:string,label:string,role:DesignUsage['role'])=>out.push({key:`local:${clientKey}:${role}`,label:`${page.name} → ${label}`,role,clientKey,nodeKind:clientKey===page.id?'Page':'Section',pageId:pageId??undefined,layoutId:ids[clientKey]?.layoutId??undefined});
    const def=page.sectionComponent;
    if(def&&matches(def.ownerClientKey,def.OwningModulePageID))add(page.id,'Component owner','Owning module');
    if(def&&matches(def.addEditClientKey,def.AddEditDesignPageID))add(page.id,'Canonical form','Add/Edit');
    for(const s of [...(page.sections??[]),...page.tabs.flatMap(t=>t.children.flatMap(c=>c.sections))]){
      const b=s.relatedGrid;if(!b)continue;
      if(matches(b.componentDesignClientKey,b.ComponentDesignPageID))add(s.id,s.name,'SectionList');
      const canonical=componentFor(b.componentDesignClientKey,b.ComponentDesignPageID)?.sectionComponent;
      const saved=savedComponent(b.ComponentDesignPageID);
      if(canonical?matches(canonical.addEditClientKey,canonical.AddEditDesignPageID):saved?matches(undefined,saved.AddEditDesignPageID):matches(b.designClientKey,b.AddEditDesignPageID))add(s.id,s.name,'Add/Edit');
    }
  }
  for(const page of catalog){
    if(loaded.has(page.PageID)||deleted.has(page.PageID)||page.PageID===targetId)continue;
    const add=(label:string,role:DesignUsage['role'],layoutId?:number)=>out.push({key:`saved:${page.PageID}:${layoutId??'root'}:${role}`,label:`${page.PageName} → ${label}`,role,pageId:page.PageID,layoutId});
    if(matches(undefined,page.OwningModulePageID))add('Component owner','Owning module');
    if(matches(undefined,page.AddEditDesignPageID))add('Canonical form','Add/Edit');
    for(const n of page.Nodes??[]){
      if(matches(undefined,n.ComponentDesignPageID))add(n.Name,'SectionList',n.LayoutID);
      const canonical=componentFor(undefined,n.ComponentDesignPageID)?.sectionComponent;
      const saved=savedComponent(n.ComponentDesignPageID);
      if(canonical?matches(canonical.addEditClientKey,canonical.AddEditDesignPageID):saved?matches(undefined,saved.AddEditDesignPageID):matches(undefined,n.AddEditDesignPageID))add(n.Name,'Add/Edit',n.LayoutID);
    }
  }
  return out.sort((a,b)=>a.label.localeCompare(b.label)||a.key.localeCompare(b.key));
}
