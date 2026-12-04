import { useFrameworkRuntime } from '../runtime/FrameworkRuntimeProvider';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useWorkspaceModel } from '../pageFramework/WorkspaceProvider';
import { buildAppUrl } from './router/appRouteMapping';
import { readNavigationPreference, validSavedNavigation, writeNavigationPreference } from './accountNavigationStorage';
import { resolveAppTab } from '../registry/moduleRegistry';
import type { AppNavigationState } from './appNavigation';

import { openRecordKey } from './openRecordLifecycle';
const identity = openRecordKey;
interface Manifest { items: AppNavigationState[]; active: string | null }
function validManifest(value: unknown): value is Manifest {
  const v = value as Manifest | null;
  return !!v && Array.isArray(v.items) && v.items.length <= 20 && v.items.every(validSavedNavigation) && (v.active === null || typeof v.active === 'string');
}
/** Route identifiers only go to storage. Drafts live in the account-scoped page provider. */
export function useOpenRecordLocations() {
  const model = useWorkspaceModel();
  const core = useFrameworkRuntime();
  const app = { ...model, urlNavigation: core.urlNavigation, routeReady: core.routeReady };
  const latest = useRef(app); latest.current = app;
  const [saved] = useState(() => readNavigationPreference('records', validManifest, {items:[],active:null}));
  const [items,setItems] = useState<AppNavigationState[]>([]);
  const [validated,setValidated] = useState(false);
  useEffect(() => {
    const controller = new AbortController(), initialUrl = window.location.pathname+window.location.search;
    void (async () => {
      const valid: AppNavigationState[] = [];
      for (const entry of saved.items) {
        try {
          const url = new URL(buildAppUrl(entry),window.location.origin);
          const result = await latest.current.urlNavigation.resolveSaved(url.pathname,url.search,controller.signal);
          if (result.ok && validSavedNavigation(result.navigation)) valid.push(result.navigation);
        } catch { /* Obsolete/unavailable routes are removed, never silently substituted. */ }
        if(controller.signal.aborted)return;
      }
      setItems(valid); setValidated(true);
      const active=valid.find(entry=>identity(entry)===saved.active);
      if(active && /^\/(?:app)?\/?$/.test(latest.current.urlNavigation.initialAddress) && initialUrl===window.location.pathname+window.location.search)
        await latest.current.urlNavigation.request(active,{replace:true});
    })();
    return()=>controller.abort();
  },[saved]);
  const current = app.navigation;
  const currentKey = identity(current);
  const routeKey = JSON.stringify(current);
  const scrollPositions = useRef(new Map<string,number>());
  useLayoutEffect(()=>{
    const panel=document.querySelector<HTMLElement>('.bs-page-panel');
    if(!panel)return;
    const position=scrollPositions.current.get(routeKey)??0;
    let restoring=true;
    const restore=()=>{panel.scrollTop=position; if(panel.scrollTop===position)restoring=false;};
    const frame=requestAnimationFrame(restore);
    const observer=new ResizeObserver(()=>{if(restoring)restore();});
    observer.observe(panel); const content=panel.firstElementChild;if(content)observer.observe(content);
    const record=()=>{if(!restoring)scrollPositions.current.set(routeKey,panel.scrollTop);};
    const interact=()=>{restoring=false;};
    panel.addEventListener('scroll',record);panel.addEventListener('wheel',interact,{passive:true});panel.addEventListener('pointerdown',interact);
    return()=>{cancelAnimationFrame(frame);observer.disconnect();panel.removeEventListener('scroll',record);panel.removeEventListener('wheel',interact);panel.removeEventListener('pointerdown',interact);};
  },[routeKey]);
  useLayoutEffect(()=>{
    if(!app.routeReady)return;
    if(!validated){
      if(validSavedNavigation(current))writeNavigationPreference('records',{items:[...saved.items.filter(entry=>identity(entry)!==currentKey),current].slice(-20),active:currentKey});
      return;
    }
    setItems(old=>{
      const next=validSavedNavigation(current) && resolveAppTab(current.parentId,current.childId)?.leaf.kind!=='list'
        ? [...old.filter(entry=>identity(entry)!==currentKey), current] : old;
      writeNavigationPreference('records',{items:next.slice(-20),active:validSavedNavigation(current)?currentKey:null});
      return next;
    });
  },[routeKey,validated,app.routeReady]);
  const remove = (keys: ReadonlySet<string>) => {
    setItems(old=>{const next=old.filter(entry=>!keys.has(identity(entry)));
      writeNavigationPreference('records',{items:next.slice(-20),active:keys.has(identity(latest.current.navigation))?null:identity(latest.current.navigation)});
      return next;
    });
    for(const [key] of scrollPositions.current){try{if(keys.has(identity(JSON.parse(key))))scrollPositions.current.delete(key);}catch{/* Obsolete cache entry. */}}
  };
  return {app,latest,items,validated,remove,current,currentKey};
}
