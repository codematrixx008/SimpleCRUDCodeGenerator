import type { Doc } from '../types/model';
import { describeLocation, resolvePageLocation } from './designerPageNavigation';
import type { SavedPageLocation } from './designerPageNavigation';
export interface DesignTab { clientKey: string; pinned?: boolean }
export interface DesignerTabsState { open: DesignTab[]; activeKey: string | null; locations: Record<string,SavedPageLocation>; recentlyClosed: string[] }
export function emptyDesignerTabs(): DesignerTabsState {return {open:[],activeKey:null,locations:{},recentlyClosed:[]};}
export function activateDesignTab(state: DesignerTabsState, key: string): DesignerTabsState {
  if (state.activeKey===key && state.open.some(t=>t.clientKey===key)) return state;
  return {...state,open:state.open.some(t=>t.clientKey===key)?state.open:[...state.open,{clientKey:key}],activeKey:key,recentlyClosed:state.recentlyClosed.filter(k=>k!==key)};
}
export function closeDesignTabs(state: DesignerTabsState, keys: string[]): DesignerTabsState {
  const closing=state.open.filter(t=>keys.includes(t.clientKey));
  const open=state.open.filter(t=>!keys.includes(t.clientKey));
  const index=state.open.findIndex(t=>t.clientKey===state.activeKey);
  return {...state,open,activeKey:open.some(t=>t.clientKey===state.activeKey)?state.activeKey:open[Math.max(0,Math.min(index,open.length-1))]?.clientKey??null,
    recentlyClosed:[...closing.map(t=>t.clientKey),...state.recentlyClosed.filter(k=>!keys.includes(k))]};
}
export function reconcileDesignTabs(state: DesignerTabsState, valid: ReadonlySet<string>): DesignerTabsState {
  const open=state.open.filter(t=>valid.has(t.clientKey));
  const activeKey=open.some(t=>t.clientKey===state.activeKey)?state.activeKey:open[0]?.clientKey??null;
  return open.length===state.open.length&&activeKey===state.activeKey?state:{...state,open,activeKey};
}
export function reorderDesignTab(state: DesignerTabsState, from: string, to: string): DesignerTabsState {
  const i=state.open.findIndex(t=>t.clientKey===from),j=state.open.findIndex(t=>t.clientKey===to);
  if(i<0||j<0||i===j)return state;
  const open=[...state.open];const [tab]=open.splice(i,1);open.splice(j,0,tab);return {...state,open};
}
export function pinDesignTab(state: DesignerTabsState,key:string):DesignerTabsState{return {...state,open:state.open.map(t=>t.clientKey===key?{...t,pinned:!t.pinned}:t)};}
export function parseDesignerTabs(raw: string): DesignerTabsState {
  const value=JSON.parse(raw) as DesignerTabsState;
  if(!value||!Array.isArray(value.open)||!Array.isArray(value.recentlyClosed)||!value.locations||typeof value.locations!=='object'||(value.activeKey!==null&&typeof value.activeKey!=='string')||value.open.some(t=>!t||typeof t.clientKey!=='string'||(t.pinned!==undefined&&typeof t.pinned!=='boolean'))||new Set(value.open.map(t=>t.clientKey)).size!==value.open.length||value.recentlyClosed.some(k=>typeof k!=='string'))throw new Error('Invalid saved Designer tabs.');
  const validId=(v:unknown)=>v===null||(typeof v==='number'&&Number.isSafeInteger(v)&&v>0);
  const locations:DesignerTabsState['locations']={};
  for(const [key,loc] of Object.entries(value.locations)){
    if(!loc||!loc.path||loc.path.pageId!==key||![loc.path.tabId,loc.path.childId].every(v=>v===null||typeof v==='string')||![loc.pageId,loc.tabLayoutId,loc.childLayoutId].every(validId))throw new Error('Invalid saved Designer location.');
    locations[key]=loc;
  }
  return {...value,locations};
}

/** Preserve canonical root identity across readback, even if the server returns different client keys. */
export function remapDesignTabs(state:DesignerTabsState,before:Doc,after:Doc):DesignerTabsState {
  const map=(key:string):string|null=>after.pages.find(p=>p.id===key)?.id??after.pages.find(p=>{
    const id=before.persistence?.identities[key]?.entityId;
    return id!=null&&after.persistence?.identities[p.id]?.entityId===id;
  })?.id??null;
  const locations:DesignerTabsState['locations']={};
  for(const [key,location] of Object.entries(state.locations)){
    const next=map(key);if(!next)continue;
    const path=resolvePageLocation(after,{...location,path:{...location.path,pageId:next}});
    if(path.pageId===next)locations[next]=describeLocation(after,path);
  }
  const open=state.open.flatMap(t=>{const clientKey=map(t.clientKey);return clientKey?[{...t,clientKey}]:[];});
  const activeKey=state.activeKey?map(state.activeKey):null;
  return reconcileDesignTabs({...state,open,activeKey,locations,recentlyClosed:state.recentlyClosed.flatMap(k=>{const next=map(k);return next?[next]:[];})},new Set(after.pages.map(p=>p.id)));
}
