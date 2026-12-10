import { useEffect, useMemo, useState } from 'react';
import type { DesignerPage } from '../../models/designer/DesignerDocument';
import type { TableSchemaItem } from '../../types/model';
import { buildDesignExplorer, findExplorerPath, type ExplorerNode, type ExplorerView } from '../../model/designExplorer';
import { Icon } from '../ui/icons';
import TreeView, { type TreeItem } from '../ui/TreeView';
import ContextMenu from '../ui/ContextMenu';
import { startDrag } from '../../lib/dnd';
import type { MenuItem, DragPayload } from '../../types/ui';

export interface SavedPagesPanelProps {
  pages: DesignerPage[];
  workspaceId?: string;
  tables?: TableSchemaItem[];
  selectedId: number | null;
  selectedLayoutId?: number | null;
  loading: boolean;
  error: string;
  busy: boolean;
  onOpen: (pageId: number, layoutId?: number) => void;
  onRefresh: () => void;
  onNewPage: () => void;
  pendingDeleteIds?: readonly number[];
  onDeleteDesign?: (pageId: number, module: boolean) => void;
  onUndoDelete?: (pageId: number) => void;
  onRelatedSource?: (payload: Extract<DragPayload,{source:'related'}>) => void;
  relatedChoices?: Record<number,string>;
  view?: ExplorerView;
  onViewChange?: (view: ExplorerView) => void;
}
function allNodes(nodes: ExplorerNode[]): ExplorerNode[] { return nodes.flatMap(n=>[n,...allNodes(n.children??[])]); }
const EMPTY_TABLES: TableSchemaItem[] = [];
export default function SavedPagesPanel({ pages, tables = EMPTY_TABLES, workspaceId = 'default', selectedId, selectedLayoutId, loading, error, busy,
  onOpen, onRefresh, onNewPage, pendingDeleteIds, onDeleteDesign, onUndoDelete, onRelatedSource, relatedChoices, view='modules', onViewChange }: SavedPagesPanelProps) {
  const [query, setQuery] = useState('');
  const [usage, setUsage] = useState<number | null>(null);
  const [menu, setMenu] = useState<{node:ExplorerNode;x:number;y:number}|null>(null);
  const [diagnostic,setDiagnostic] = useState('');
  const [focus, setFocus] = useState<{pageId:number;layoutId?:number}|null>(null);
  const storageKey = `smartoffice-design-explorer-v1:${workspaceId}:${view}`;
  const [prefs,setPrefs] = useState<Record<string,Record<string,boolean>>>({});
  const expanded = prefs[storageKey] ?? {};
  useEffect(() => {
    try { const saved=JSON.parse(localStorage.getItem(storageKey)??'{}');
      const safe=Object.fromEntries(Object.entries(saved).filter(([,v])=>typeof v==='boolean')) as Record<string,boolean>;
      setPrefs(prev=>({...prev,[storageKey]:prev[storageKey]??safe})); } catch { /* optional UI state */ }
  },[storageKey]);
  const updateExpanded=(changes:Record<string,boolean>)=>setPrefs(prev=>{
    const next={...prev[storageKey],...changes};try{localStorage.setItem(storageKey,JSON.stringify(next));}catch{/* optional */}return {...prev,[storageKey]:next};
  });
  const roots=useMemo(()=>buildDesignExplorer(pages,tables,view),[pages,tables,view]);
  const full=useMemo(()=>allNodes(roots),[roots]);
  const desired=focus??(selectedId!=null?{pageId:selectedId,layoutId:selectedLayoutId??undefined}:null);
  const activePath=desired?(findExplorerPath(roots,desired.pageId,desired.layoutId)??findExplorerPath(roots,desired.pageId)??[]):[];
  // Cross navigation expands the actual destination, not just the first matching reference.
  useEffect(()=>{if(!focus)return;const path=findExplorerPath(roots,focus.pageId,focus.layoutId)??findExplorerPath(roots,focus.pageId);if(path)updateExpanded(Object.fromEntries(path.map(id=>[id,true])));},[view,focus,roots]); // eslint-disable-line react-hooks/exhaustive-deps
  const reveal=(n:ExplorerNode,next:ExplorerView)=>{const id=next==='pages'?(n.hostPageId??n.pageId):n.pageId; if(id==null)return;setQuery('');setUsage(null);setFocus({pageId:id,layoutId:next==='pages'?(n.hostLayoutId??n.layoutId):n.layoutId});onViewChange?.(next);};
  const reusePayload=(n:ExplorerNode):Extract<DragPayload,{source:'related'}>|undefined=>{
    const p=pages.find(p=>p.PageID===n.pageId);
    if(!p||pendingDeleteIds?.includes(p.PageID)||n.layoutId!=null||!onRelatedSource||!p.IsActive||p.LayoutType!=='Component'||p.DesignPurpose!=='Custom'||!p.ComponentName||!p.OwningModulePageID||p.PrimaryTableID==null||loading||error)return;
    const choice=relatedChoices?.[p.PageID];
    if(!choice)return;
    return {source:'related',kind:'component',tableId:p.PrimaryTableID,workspaceId,component:choice};
  };
  const actions=(n:ExplorerNode):MenuItem[]=>{
    const result:MenuItem[]=[]; const p=pages.find(p=>p.PageID===n.pageId);
    const target = n.modulePageId ?? n.pageId;
    if (target != null && pendingDeleteIds?.includes(target)) {
      if (onUndoDelete) result.push({label:'Undo pending deletion',onClick:()=>onUndoDelete(target)});
      return result;
    }
    if (target != null && (n.modulePageId != null || n.kind === 'design') && onDeleteDesign)
      result.push({label:n.modulePageId != null?'Delete Module':'Delete Design',onClick:()=>onDeleteDesign(target,n.modulePageId != null)});
    const reuse=reusePayload(n);if(reuse)result.push({label:'Add to current Detail',onClick:()=>onRelatedSource?.(reuse)});
    const placement=n.hostPageId!=null&&n.hostLayoutId!=null;
    if(n.pageId!=null)result.push({label:n.layoutId!=null?'Go to placement':n.kind==='reference'?'Open Component / Design':'Open Design',onClick:()=>onOpen(n.pageId!,n.layoutId)});
    if(placement&&n.layoutId==null)result.push({label:'Go to Section',onClick:()=>onOpen(n.hostPageId!,n.hostLayoutId)});
    const placementMetadata=pages.find(page=>page.PageID===(n.hostPageId??n.pageId))?.Nodes?.find(node=>node.LayoutID===(n.hostLayoutId??n.layoutId));
    const component=placementMetadata?.ComponentDesignPageID!=null?pages.find(page=>page.PageID===placementMetadata.ComponentDesignPageID):undefined;
    const formId=component?component.AddEditDesignPageID:placementMetadata?.AddEditDesignPageID??p?.AddEditDesignPageID;
    if(formId!=null&&pages.some(page=>page.PageID===formId&&page.LayoutType==='Popup'&&page.DesignPurpose==='AddEdit'))result.push({label:'Open Add/Edit Form',onClick:()=>onOpen(formId)});
    if(p&&n.layoutId==null)result.push({label:'Find Usages',onClick:()=>{setUsage(p.PageID);setQuery('');setFocus(null);onViewChange?.('pages');}});
    if(onViewChange&&n.pageId!=null)result.push({label:view==='modules'?'Show in Pages':'Show in Modules',onClick:()=>reveal(n,view==='modules'?'pages':'modules')});
    if(n.diagnostic)result.push({label:'Show diagnostic',onClick:()=>setDiagnostic(n.diagnostic!)});
    return result;
  };
  const usageRoots=usage==null||view!=='pages'?roots:[...pages.flatMap(p=>(p.Nodes??[]).filter(n=>n.ComponentDesignPageID===usage||(n.ComponentDesignPageID!=null?pages.find(c=>c.PageID===n.ComponentDesignPageID)?.AddEditDesignPageID:n.AddEditDesignPageID)===usage).map(n=>({id:`find:${p.PageID}:${n.LayoutID}`,label:`${p.PageName} → ${n.Name}`,kind:'reference' as const,pageId:p.PageID,layoutId:n.LayoutID,hostPageId:p.PageID,hostLayoutId:n.LayoutID}))),...pages.filter(p=>p.AddEditDesignPageID===usage).map(p=>({id:`find:form:${p.PageID}`,label:`${p.ComponentName??p.PageName} → Add/Edit`,kind:'reference' as const,pageId:p.PageID}))];
  const toItem=(n:ExplorerNode):TreeItem=>{
    const open=expanded[n.id]??activePath.includes(n.id);
    const target = n.modulePageId ?? n.pageId;
    const pending = target != null && pendingDeleteIds?.includes(target);
    const deleteLabel = n.modulePageId != null ? 'Delete module' : 'Delete design';
    const select=()=>{setFocus(null);setDiagnostic(n.diagnostic??'');if(n.pageId!=null)onOpen(n.pageId,n.layoutId);else if(n.hostPageId!=null&&n.hostLayoutId!=null)onOpen(n.hostPageId,n.hostLayoutId);};
    const options=actions(n);const reuse=reusePayload(n);
    return {id:n.id,label:pending? n.label+' (pending deletion)' : n.label,title:[n.title??n.label,n.diagnostic].filter(Boolean).join(' — '),searchText:`${n.label} ${n.title??''} ${n.diagnostic??''}`,
      icon:n.kind==='folder'?'folder':n.kind==='tab'?'tabLayout':n.kind==='section'?'listLayout':n.kind==='warning'?'eyeOff':n.kind==='reference'?'arrowRight':'file',
      iconClassName:n.kind==='folder'?'folder':n.kind==='reference'?'module':'design',expanded:open,onToggle:()=>updateExpanded({[n.id]:!open}),
      selected:activePath[activePath.length-1]===n.id, disabled:busy,children:n.children?.map(toItem),
      draggable:!!reuse&&!busy,onDragStart:reuse&&!busy?e=>startDrag(e,reuse):undefined,
      onSelect:n.kind!=='folder'&&!pending?select:undefined,
      onContextMenu:options.length&&!busy?e=>{e.preventDefault();e.stopPropagation();setMenu({node:n,x:e.clientX,y:e.clientY});}:undefined,
      trailing:options.length>0&&!busy?<>{target != null && (n.modulePageId != null || n.kind === 'design') && (
        pending ? onUndoDelete && <button type="button" className="icon-mini" title="Undo pending deletion" aria-label={'Undo deletion of '+n.label} onClick={()=>onUndoDelete(target)}><Icon name="undo" /></button>
          : onDeleteDesign && <button type="button" className="icon-mini" title={deleteLabel} aria-label={deleteLabel+' '+n.label} onClick={()=>onDeleteDesign(target,n.modulePageId != null)}><Icon name="trash" /></button>
      )}<button type="button" className="icon-mini dne-menu-trigger" title={`Actions for ${n.label}`} aria-label={`Actions for ${n.label}`} onClick={e=>{const r=e.currentTarget.getBoundingClientRect();setMenu({node:n,x:r.left,y:r.bottom});}}>⋯</button></>:undefined,
    };
  };
  const focused=full.find(n=>n.id===activePath[activePath.length-1]);
  return <section className="saved-pages-panel" aria-label="Saved designs" onKeyDown={e=>{if(e.key==='Escape'&&menu){e.preventDefault();e.stopPropagation();setMenu(null);}}}>
    <div className="saved-pages-heading"><strong>{view==='modules'?'Module Explorer':'Page Explorer'}</strong>
      <button type="button" className="btn sm" disabled={busy||loading} onClick={onRefresh}>Refresh</button>
      <button type="button" className="icon-mini" title="New design" aria-label="New design" disabled={busy} onClick={onNewPage}><Icon name="plus" /></button>
    </div>
    <div className="dne-search-row"><input className="text-input" type="search" aria-label="Search designs" placeholder={view==='modules'?'Search modules or designs…':'Search pages or sections…'} value={query} onChange={e=>setQuery(e.target.value)} /><button type="button" className="icon-mini" aria-label="Expand all designs" title="Expand all" onClick={()=>updateExpanded(Object.fromEntries(full.filter(n=>n.children?.length).map(n=>[n.id,true])))}>+</button><button type="button" className="icon-mini" aria-label="Collapse all designs" title="Collapse all" onClick={()=>updateExpanded(Object.fromEntries(full.filter(n=>n.children?.length).map(n=>[n.id,false])))}>−</button></div>
    {usage!=null&&view==='pages'&&<div className="dne-usage-filter"><span>Usages: {pages.find(p=>p.PageID===usage)?.PageName??usage}</span><button className="btn sm" onClick={()=>setUsage(null)}>Clear</button></div>}
    {error&&<p className="ws-error small" role="alert">{error}</p>}{loading&&<p className="muted small" role="status">Loading designs…</p>}
    <div className="saved-pages-list tree-view-scroll"><TreeView items={usageRoots.map(toItem)} label={view==='modules'?'Module designs':'Page designs'} query={query}/>
      {!loading&&!error&&!usageRoots.length&&<p className="muted small">{usage!=null?'No saved usages.':'No saved designs.'}</p>}
    </div>
    {(diagnostic||focused?.diagnostic)&&<div className="dne-diagnostic" role="status">{diagnostic||focused?.diagnostic}</div>}
    {menu&&<ContextMenu menu={{kind:'Page',id:menu.node.id,x:menu.x,y:menu.y}} items={actions(menu.node)} onClose={()=>setMenu(null)}/>}
  </section>;
}
