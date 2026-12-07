import type { DesignerCatalogNode, DesignerPage } from '../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../types/model';
import { defaultSectionComponentName } from './sectionComponentIdentity';

export type ExplorerView = 'modules' | 'pages';
export type ExplorerKind = 'folder' | 'design' | 'tab' | 'section' | 'reference' | 'warning' | 'source';
export interface ExplorerNode {
  id: string; label: string; kind: ExplorerKind; title?: string;
  pageId?: number; layoutId?: number; hostPageId?: number; hostLayoutId?: number; sourcePageId?: number; sourcePath?: string;
  children?: ExplorerNode[]; diagnostic?: string;
}
export const isMainDesign = (p: DesignerPage) => (!p.LayoutType || p.LayoutType === 'Page') && (!p.DesignPurpose || p.DesignPurpose === 'Main');
export const isSectionDesign = (p: DesignerPage) => p.LayoutType === 'Component' && p.DesignPurpose === 'Custom' && !!p.ComponentName;
export const supportsGeneration = (p: DesignerPage) => p.IsActive && p.PrimaryTableID != null && (isMainDesign(p) || (isSectionDesign(p) && p.OwningModulePageID != null) || (p.LayoutType === 'Popup' && p.DesignPurpose === 'AddEdit'));
export const categoryOf = (p: DesignerPage) => p.DesignPurpose === 'Lookup' ? 'Lookups' : p.DesignPurpose === 'Search' ? 'Search Designs' :
  p.LayoutType === 'Component' ? 'Sections' : p.LayoutType === 'Popup' || p.LayoutType === 'Drawer' || p.DesignPurpose === 'AddEdit' ? 'Forms / Popups' : isMainDesign(p) ? 'Pages' : 'Other Designs';
const sourceNode = (key:string,pageId:number,path?:string,label?:string): ExplorerNode => ({id:`${key}:source`,kind:'source',label:label??(path?path.split('/').pop()!: 'Source Files'),sourcePageId:pageId,sourcePath:path,title:path?`Open source at ${path} (existence checked on open)`: 'View associated workspace source'});
const labelOf = (p: DesignerPage) => p.ComponentName || p.PageName;
const folder = (id: string, label: string, children: ExplorerNode[]): ExplorerNode => ({ id, label, kind: 'folder', children });
const sort = (nodes: ExplorerNode[]) => [...nodes].sort((a,b) => a.label.localeCompare(b.label) || a.id.localeCompare(b.id));
export function buildDesignExplorer(pages: DesignerPage[], tables: TableSchemaItem[], view: ExplorerView): ExplorerNode[] {
  const byId = new Map(pages.map(p => [p.PageID,p]));
  const tableNames = new Map(tables.map(t => [t.id,t.name]));
  const main = pages.filter(isMainDesign);
  const mainByTable = new Map<number, DesignerPage[]>();
  for (const p of main) if (p.PrimaryTableID != null) mainByTable.set(p.PrimaryTableID,[...(mainByTable.get(p.PrimaryTableID) ?? []),p]);
  const ownerOf = (p: DesignerPage): DesignerPage | undefined => {
    if (isMainDesign(p)) return p;
    if (p.OwningModulePageID != null) {
      const owner = byId.get(p.OwningModulePageID);
      return owner && isMainDesign(owner) && owner.PrimaryTableID === p.PrimaryTableID && owner.IsActive ? owner : undefined;
    }
    if (isSectionDesign(p)) return undefined; // don't infer independent SectionList ownership
    const owners = [...new Set(pages.filter(c => c.AddEditDesignPageID === p.PageID && c.OwningModulePageID != null).map(c=>c.OwningModulePageID!))];
    if (owners.length) { const owner = byId.get(owners[0]); return owners.length === 1 && owner && isMainDesign(owner) && owner.PrimaryTableID === p.PrimaryTableID && owner.IsActive ? owner : undefined; }
    const candidates = p.PrimaryTableID == null ? [] : mainByTable.get(p.PrimaryTableID) ?? [];
    return candidates.length === 1 ? candidates[0] : undefined;
  };
  const usages = new Map<number, DesignerCatalogNode[]>();
  const isPlacement = (n: DesignerCatalogNode) => n.HasRelatedGrid || (n.LayoutType === 'Section' && n.SectionType === 'Grid' && n.GridTableID != null && n.GridTableID !== byId.get(n.HostPageID)?.PrimaryTableID);
  const placements = pages.flatMap(p => (p.Nodes ?? []).filter(isPlacement));
  const componentFor = (n: DesignerCatalogNode) => n.ComponentDesignPageID == null ? undefined : byId.get(n.ComponentDesignPageID);
  for (const n of placements) {
    const component = componentFor(n);
    // Linked component root is canonical for Add/Edit. Do not trust stale host copy.
    for (const id of new Set([n.ComponentDesignPageID, component ? component.AddEditDesignPageID : n.AddEditDesignPageID])) if (id != null) usages.set(id,[...(usages.get(id) ?? []),n]);
  }
  const design = (p: DesignerPage, id = `design:${p.PageID}`, children: ExplorerNode[] = []): ExplorerNode => {
    const owner = ownerOf(p);
    const diagnostic = isSectionDesign(p) && !owner ? 'Reusable SectionList has no valid committed owning module. Open the design, select the owner and Final Save.' : undefined;
    const prefix=owner && /^[A-Za-z][A-Za-z0-9]*$/.test(owner.PageKey) ? `client/src/modules/${owner.PageKey}/` : undefined;
    const source = isSectionDesign(p) && prefix && /^[A-Z][A-Za-z0-9]{0,127}$/.test(p.ComponentName!) ? sourceNode(id,p.PageID,`${prefix}sections/${p.ComponentName}.tsx`) : sourceNode(id,p.PageID);
    return {id,label:labelOf(p),kind:'design',pageId:p.PageID,title:`${p.PageTitle || p.PageName} · ${p.LayoutType ?? 'Page'}${owner ? ` · Owner: ${owner.PageName}` : ''}${diagnostic ? ` · ${diagnostic}` : ''}`,diagnostic,children:[...children,source]};
  };
  const ref = (id: number, key: string, n: DesignerCatalogNode, name?: string): ExplorerNode => {
    const p = byId.get(id);
    return p ? {id:key,label:name ?? labelOf(p),kind:'reference',pageId:id,hostPageId:n.HostPageID,hostLayoutId:n.LayoutID,title:`Reference to ${p.PageName} · ${p.ComponentName ?? p.DesignPurpose ?? p.LayoutType ?? 'Design'}`,children:[sourceNode(key,p.PageID)]}
      : {id:key,label:`Missing design ${id}`,kind:'warning',hostPageId:n.HostPageID,hostLayoutId:n.LayoutID,diagnostic:`Saved reference ${id} does not resolve. Review placement and Final Save.`};
  };
  const inlineOwner = (n:DesignerCatalogNode) => n.GridTableID!=null && mainByTable.get(n.GridTableID)?.length===1 ? mainByTable.get(n.GridTableID)![0] : undefined;
  const inlineSource = (n:DesignerCatalogNode,key:string):ExplorerNode[] => { const owner=inlineOwner(n);return owner?[sourceNode(key,owner.PageID,`client/src/modules/${owner.PageKey}/sections/${defaultSectionComponentName(n.Name)}.tsx`,'Owning module source')]:[]; };
  const placementWarning = (n: DesignerCatalogNode) => n.ComponentDesignPageID == null ? 'Inline / legacy SectionList. No independent component identity. Open placement and use Create Reusable SectionList, select its owning module and Final Save if independent generation is intended.' : undefined;
  const placementChildren = (n: DesignerCatalogNode): ExplorerNode[] => {
    const key = `layout:${n.HostPageID}:${n.LayoutID}`;
    const out: ExplorerNode[] = [];
    const component = componentFor(n);
    if (n.ComponentDesignPageID != null) out.push(ref(n.ComponentDesignPageID,`${key}:component`,n));
    else if (isPlacement(n)) out.push({id:`${key}:legacy`,label:'Inline / legacy section',kind:'warning',hostPageId:n.HostPageID,hostLayoutId:n.LayoutID,diagnostic:placementWarning(n),sourcePageId:inlineOwner(n)?.PageID,children:inlineSource(n,`${key}:legacy`)});
    const formId = component ? component.AddEditDesignPageID : n.AddEditDesignPageID;
    if (formId != null) out.push(ref(formId,`${key}:form`,n));
    return out;
  };
  const hierarchy = (p: DesignerPage): ExplorerNode[] => {
    const byParent = new Map<number,DesignerCatalogNode[]>();
    for (const n of p.Nodes ?? []) byParent.set(n.ParentLayoutID,[...(byParent.get(n.ParentLayoutID) ?? []),n]);
    const walk = (parent: number, seen: Set<number>): ExplorerNode[] => (byParent.get(parent) ?? []).slice().sort((a,b)=>(a.PositionIndex??0)-(b.PositionIndex??0)||a.LayoutID-b.LayoutID).flatMap(n => {
      if (seen.has(n.LayoutID)) return [];
      const children = walk(n.LayoutID,new Set([...seen,n.LayoutID]));
      if (n.LayoutType === 'Row') return children; // legacy row is a layout wrapper, not a design
      const node: ExplorerNode = {id:`layout:${p.PageID}:${n.LayoutID}`,label:n.Name,kind:n.LayoutType==='Section'?'section':'tab',pageId:p.PageID,layoutId:n.LayoutID,title:`${n.Name} · ${n.SectionType ?? n.TabType ?? n.LayoutType}`,diagnostic:placementWarning(n) && isPlacement(n) ? placementWarning(n) : undefined,children:[...children,...placementChildren(n)]};
      return [node];
    });
    return p.RootLayoutID == null ? [] : walk(p.RootLayoutID,new Set([p.RootLayoutID]));
  };
  const usageNodes = (p: DesignerPage) => (usages.get(p.PageID) ?? []).map(n=>({id:`usage:${p.PageID}:${n.HostPageID}:${n.LayoutID}`,label:`${byId.get(n.HostPageID)?.PageName ?? n.HostPageID} → ${n.Name}`,kind:'reference' as const,pageId:n.HostPageID,layoutId:n.LayoutID,hostPageId:n.HostPageID,hostLayoutId:n.LayoutID}));
  const ownDesign = (p: DesignerPage) => {
    const children: ExplorerNode[] = [];
    if (p.AddEditDesignPageID != null) {
      const f = byId.get(p.AddEditDesignPageID);
      children.push(f ? {id:`form:${p.PageID}:${f.PageID}`,label:labelOf(f),kind:'reference',pageId:f.PageID,title:'Canonical Add/Edit design'} : {id:`missing-form:${p.PageID}`,label:`Missing Add/Edit ${p.AddEditDesignPageID}`,kind:'warning',diagnostic:'The canonical Add/Edit reference is missing.'});
    }
    const used = usageNodes(p);
    if (used.length) children.push(folder(`used:${p.PageID}`,'Used By',sort(used)));
    return design(p,`design:${p.PageID}`,children);
  };
  const reusable = pages.filter(p=>isSectionDesign(p)&&p.IsActive&&p.PrimaryTableID!=null&&!!ownerOf(p)&&(p.AddEditDesignPageID==null||pages.some(f=>f.PageID===p.AddEditDesignPageID&&f.IsActive&&f.LayoutType==='Popup'&&f.DesignPurpose==='AddEdit'&&f.PrimaryTableID===p.PrimaryTableID)));
  const reusableFolder = () => folder('reusable-components','Reusable Components',sort(reusable.map(p=>{const n=ownDesign(p);return {...n,id:`reusable:${p.PageID}`,kind:'reference' as const,title:`Drag to a Detail section · ${n.title??n.label}`,children:undefined};})));
  if (view === 'pages') {
    const roots = sort(main.map(p=>design(p,`page:${p.PageID}`,hierarchy(p))));
    const independent = pages.filter(p=>!isMainDesign(p) && !(usages.get(p.PageID)?.length));
    if(independent.length) roots.push(folder('pages:independent','Independent Designs',sort(independent.map(ownDesign))));
    if(reusable.length)roots.push(reusableFolder());
    return roots;
  }
  const groups = new Map<string,{label:string; categories:Map<string,ExplorerNode[]>}>();
  const ensure = (id:string,label:string) => { let g=groups.get(id); if(!g){g={label,categories:new Map()};groups.set(id,g);} return g; };
  const groupFor = (p: DesignerPage) => { const owner=ownerOf(p); return owner ? ensure(`owner:${owner.PageID}`,tableNames.get(owner.PrimaryTableID ?? -1) && (mainByTable.get(owner.PrimaryTableID ?? -1)?.length ?? 0)===1 ? tableNames.get(owner.PrimaryTableID ?? -1)! : owner.PageName) : ensure(`unassigned:${p.PrimaryTableID ?? 'none'}`,`${tableNames.get(p.PrimaryTableID ?? -1) ?? (p.PrimaryTableID==null?'Unassigned':`Table ${p.PrimaryTableID}`)} · Unassigned`); };
  const add = (g:ReturnType<typeof ensure>,category:string,node:ExplorerNode) => g.categories.set(category,[...(g.categories.get(category)??[]),node]);
  for (const p of pages) add(groupFor(p),categoryOf(p),ownDesign(p));
  for (const n of placements) {
    const host = byId.get(n.HostPageID); if(!host)continue;
    if(n.ComponentDesignPageID != null) add(groupFor(host),'Used Components', { ...ref(n.ComponentDesignPageID,`host:${n.HostPageID}:${n.LayoutID}`,n), title:`${host.PageName} → ${n.Name}`,children:[...(componentFor(n)?[sourceNode(`host:${n.HostPageID}:${n.LayoutID}`,n.ComponentDesignPageID)]:[]),...placementChildren(n).filter(c=>!c.id.endsWith(':component'))] });
    else {
      const owners=n.GridTableID==null?[]:mainByTable.get(n.GridTableID)??[];
      const g=owners.length===1?groupFor(owners[0]):ensure(`unassigned:${n.GridTableID??'none'}`,`${tableNames.get(n.GridTableID??-1)??'Unassigned'} · Unassigned`);
      add(g,'Inline Sections',{id:`inline:${n.HostPageID}:${n.LayoutID}`,label:n.Name,kind:'section',pageId:n.HostPageID,layoutId:n.LayoutID,hostPageId:n.HostPageID,hostLayoutId:n.LayoutID,title:`Placed in ${host.PageName} (not an independent design)`,diagnostic:placementWarning(n),sourcePageId:owners.length===1?owners[0].PageID:undefined,children:placementChildren(n)});
    }
  }
  const categories=['Pages','Sections','Forms / Popups','Lookups','Search Designs','Other Designs','Inline Sections','Used Components'];
  const roots=sort([...groups].map(([id,g])=>folder(id,g.label,categories.filter(c=>g.categories.has(c)).map(c=>folder(`${id}:${c}`,c,sort(g.categories.get(c)!))))));
  if(reusable.length)roots.push(reusableFolder());
  return roots;
}

export function findExplorerPath(nodes: ExplorerNode[], pageId: number, layoutId?: number): string[] | null {
  function walk(items: ExplorerNode[], references: boolean): string[] | null {
    for (const n of items) {
      if(n.pageId===pageId && (layoutId!=null?n.layoutId===layoutId:references?n.kind==='reference':n.kind==='design'))return [n.id];
      const child=walk(n.children??[],references);if(child)return [n.id,...child];
    }
    return null;
  }
  return walk(nodes,false)??walk(nodes,true);
}
