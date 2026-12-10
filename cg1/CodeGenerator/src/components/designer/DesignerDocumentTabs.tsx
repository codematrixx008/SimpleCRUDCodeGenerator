import {useEffect,useRef,useState} from 'react';
import ContextMenu from '../ui/ContextMenu';
import type {ContextMenuState,MenuItem} from '../../types/ui';
import type {PageNode} from '../../types/model';
import type {DesignerTabsState} from '../../model/designerDocumentTabs';
export interface DesignerDocumentTabsProps {
  pages:PageNode[]; state:DesignerTabsState; pending:ReadonlySet<string>; onActivate:(key:string)=>void;
  onClose:(keys:string[])=>void; onPin:(key:string)=>void; onReorder:(from:string,to:string)=>void; onAdd:()=>unknown;
}
export default function DesignerDocumentTabs({pages,state,pending,onActivate,onClose,onPin,onReorder,onAdd}:DesignerDocumentTabsProps){
  const [context,setContext]=useState<ContextMenuState|null>(null);
  const viewport=useRef<HTMLDivElement>(null);const dragging=useRef<string|null>(null);
  const pageFor=(key:string)=>pages.find(p=>p.id===key);
  const name=(key:string)=>pageFor(key)?.name??key;
  useEffect(()=>{const el=viewport.current;const active=el?.querySelector<HTMLElement>('[aria-selected="true"]');if(!el||!active)return;const a=active.getBoundingClientRect(),b=el.getBoundingClientRect();if(a.left<b.left)el.scrollLeft+=a.left-b.left;else if(a.right>b.right)el.scrollLeft+=a.right-b.right;},[state.activeKey,state.open]);
  const step=(key:string,delta:number)=>{const i=state.open.findIndex(t=>t.clientKey===key);const next=state.open[(i+delta+state.open.length)%state.open.length];if(next){onActivate(next.clientKey);requestAnimationFrame(()=>viewport.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());}};
  const contextItems:MenuItem[]=context?[
    {label:state.open.find(t=>t.clientKey===context.id)?.pinned?'Unpin Tab':'Pin Tab',onClick:()=>onPin(context.id)},
    {label:'Close Tab',onClick:()=>onClose([context.id])},
    {label:'Close Others',onClick:()=>onClose(state.open.filter(t=>t.clientKey!==context.id&&!t.pinned).map(t=>t.clientKey))},
    {label:'Close All',onClick:()=>onClose(state.open.map(t=>t.clientKey))},
  ]:[];
  return <div className="mdw-strip">
    <div className="mdw-scroll" ref={viewport} role="tablist" aria-label="Open designs" onKeyDown={e=>{if(!state.activeKey)return;if(e.key==='ArrowRight'||e.key==='ArrowLeft'||(e.ctrlKey&&e.key==='Tab')){e.preventDefault();step(state.activeKey,e.key==='ArrowLeft'||e.shiftKey?-1:1);}else if(e.key==='Home'||e.key==='End'){e.preventDefault();const t=state.open[e.key==='Home'?0:state.open.length-1];if(t){onActivate(t.clientKey);requestAnimationFrame(()=>viewport.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus());}}}}>
      {state.open.filter(t=>pageFor(t.clientKey)).map(t=><div key={t.clientKey} className={'mdw-tab'+(t.clientKey===state.activeKey?' active':'')} onContextMenu={e=>{e.preventDefault();e.stopPropagation();setContext({kind:'Page',id:t.clientKey,x:e.clientX,y:e.clientY});}} draggable onDragStart={e=>{dragging.current=t.clientKey;e.dataTransfer.setData('text/plain',t.clientKey);e.dataTransfer.effectAllowed='move';}} onDragEnd={()=>{dragging.current=null;}} onDragOver={e=>{if(dragging.current)e.preventDefault();}} onDrop={e=>{if(dragging.current){e.preventDefault();onReorder(dragging.current,t.clientKey);dragging.current=null;}}}>
        <button type="button" className="mdw-tab-label" role="tab" aria-selected={t.clientKey===state.activeKey} aria-controls="mdw-canvas" tabIndex={t.clientKey===state.activeKey?0:-1} title={name(t.clientKey)+(pending.has(t.clientKey)?' — Pending SQL save':'')} onClick={()=>onActivate(t.clientKey)}>{t.pinned&&<span aria-label="Pinned">◆ </span>}<span className="mdw-name">{name(t.clientKey)}</span>{pending.has(t.clientKey)&&<span aria-label="Pending SQL save" className="mdw-dot">●</span>}</button>
        <button type="button" className="mdw-close" aria-label={`Close ${name(t.clientKey)}`} title="Close design (keeps draft)" onClick={()=>onClose([t.clientKey])}>×</button>
      </div>)}
    </div>
    <details className="mdw-overflow"><summary aria-label="Design tabs and commands" title="Design tabs and commands">⋯</summary><div className="mdw-menu" onClick={e=>{if((e.target as Element).closest('button'))e.currentTarget.closest('details')?.removeAttribute('open');}}>
      {state.open.map(t=><button key={t.clientKey} onClick={()=>onActivate(t.clientKey)}>{t.clientKey===state.activeKey?'✓ ':''}{name(t.clientKey)}</button>)}
      {state.activeKey&&<><button onClick={()=>onPin(state.activeKey!)}>{state.open.find(t=>t.clientKey===state.activeKey)?.pinned?'Unpin':'Pin'} active tab</button><button onClick={()=>onClose(state.open.filter(t=>t.clientKey!==state.activeKey&&!t.pinned).map(t=>t.clientKey))}>Close Others</button></>}
      <button disabled={!state.open.length} onClick={()=>onClose(state.open.map(t=>t.clientKey))}>Close All</button>
      {state.recentlyClosed.filter(k=>pageFor(k)).slice(0,10).map(k=><button key={k} onClick={()=>onActivate(k)}>Reopen {name(k)}</button>)}
    </div></details>
    <ContextMenu menu={context} items={contextItems} onClose={()=>setContext(null)}/>
    <button className="ghost-add" onClick={onAdd} title="Add another design">+ Design</button>
  </div>;
}
