import type { AppNavigationState } from './appNavigation';
import { useEffect, useRef, useState } from 'react';
import { useBsMessages, useBsPageRuntime } from 'my-bs-controls';
export interface CloseRecordChoice {key:string;label:string}
import { useAppStore, useAppSelector } from '../state/hooks';
import { getAccountSessionRevision } from '../userContext/accountSession';
import { parentById } from '../registry/moduleRegistry';
import { pageIdentityScope } from '../registry/pageResources';
import { buildAppUrl } from './router/appRouteMapping';
import { closeFallback, detailLocation, openRecordKey, openRecordScopes, type CloseDecision } from './openRecordLifecycle';
import type { useOpenRecordLocations } from './useOpenRecordLocations';

type Locations=ReturnType<typeof useOpenRecordLocations>;
export function useCloseOpenRecords(locations:Locations) {
  const latest=useRef(locations);latest.current=locations;
  const runtime=useBsPageRuntime(),store=useAppStore(),t=useBsMessages();
  const contextToken=useAppSelector(state=>JSON.stringify(state.dataContext));
  const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
  const [choices,setChoices]=useState<CloseRecordChoice[]|null>(null);
  const resolver=useRef<((value:Record<string,CloseDecision>|null)=>void)|null>(null);
  const controller=useRef<AbortController|null>(null),running=useRef(false);
  const resolve=(value:Record<string,CloseDecision>|null)=>{resolver.current?.(value);resolver.current=null;setChoices(null);};
  useEffect(()=>()=>{controller.current?.abort();resolver.current?.(null);latest.current.app.urlNavigation.endClose();},[]);
  useEffect(()=>()=>{controller.current?.abort();resolver.current?.(null);resolver.current=null;running.current=false;setBusy(false);setChoices(null);latest.current.app.urlNavigation.endClose();},[contextToken]);
  // Block edits during the short serialized close operation. Dialogs remain outside panels.
  useEffect(()=>{
    if(!busy)return;
    const previous=new Map<HTMLElement,boolean>();
    const mark=()=>document.querySelectorAll<HTMLElement>('.bs-page-panel,.heading-tools').forEach(el=>{if(!previous.has(el)){previous.set(el,el.inert);el.inert=true;}});
    mark();const observer=new MutationObserver(mark);observer.observe(document.body,{childList:true,subtree:true});
    return()=>{observer.disconnect();previous.forEach((value,el)=>{el.inert=value;});};
  },[busy]);
  async function requestClose(keys:ReadonlySet<string>) {
    const host=latest.current;
    if(running.current||!host.validated||!host.app.urlNavigation.beginClose())return;
    running.current=true;setBusy(true);setMessage('');
    const abort=new AbortController();controller.current=abort;
    const session=getAccountSessionRevision(),dataContext=JSON.stringify(store.getState().dataContext);
    const alive=()=>!abort.signal.aborted&&session===getAccountSessionRevision()&&dataContext===JSON.stringify(store.getState().dataContext);
    const fail=(fallback:string)=>{if(alive())setMessage(fallback);};
    try {
      const targets=host.items.filter(e=>keys.has(openRecordKey(e)));if(!targets.length)return;
      const original={...host.current,contextIds:{...host.current.contextIds}};
      const scope=pageIdentityScope(original),main=runtime.pendingPages.get(scope);
      const childDirty=runtime.pendingPages.getPending(scope).some(p=>p!==main&&p.isDirty());
      if(childDirty){fail(t('FinishChildBeforeClose','Finish or cancel the open section editor/upload before closing records.'));return;}
      const draftEntries=(entry:AppNavigationState)=>{const scopes=openRecordScopes(entry);return [...(runtime.retainedDrafts?.entries()??[])].filter(([,draft])=>scopes.has(draft.pageScope)&&draft.dirty);};
      if(targets.some(e=>draftEntries(e).some(([,draft])=>draft.saving))){fail(t('CloseWaitForSave','Wait for the current save to finish.'));return;}
      const dirty=targets.filter(entry=>draftEntries(entry).length||openRecordKey(entry)===openRecordKey(original)&&main?.isDirty());
      let decisions:Record<string,CloseDecision>={};
      if(dirty.length){
        decisions=await new Promise<Record<string,CloseDecision>|null>(done=>{
          resolver.current=done;setChoices(dirty.map(entry=>({key:openRecordKey(entry),label:`${t(parentById(entry.parentId)?.label??entry.workspace,entry.workspace)} #${entry.recordId}`})));
        })??{};
        if(!dirty.every(entry=>decisions[openRecordKey(entry)]))return;
      }
      if(!alive())return;
      const needsInactiveSave=dirty.some(e=>decisions[openRecordKey(e)]==='save'&&openRecordKey(e)!==openRecordKey(original));
      if(needsInactiveSave&&main?.isDirty()&&!draftEntries(original).length){fail(t('FinishMainBeforeClose','Save or cancel this form before saving other open records.'));return;}
      // Activate the exact Detail and use its own currently registered form Save.
      
      for(const entry of dirty.filter(e=>decisions[openRecordKey(e)]==='save')){
        if(!alive())return;
        const detail=detailLocation(entry);if(!detail){fail(t('CloseCannotSave','This record cannot be saved here. Choose Discard or Cancel.'));return;}
        if(!await latest.current.app.urlNavigation.navigateForClose(detail)){fail(t('CloseRecordUnavailable','The record could not be opened. It has stayed in the open-record list.'));return;}
        const expected=pageIdentityScope(detail);let pending=runtime.pendingPages.get(expected);
        const deadline=Date.now()+15000;
        while(alive()&&Date.now()<deadline&&(!latest.current.app.routeReady||pageIdentityScope(latest.current.current)!==expected||!pending)){
          await new Promise(done=>setTimeout(done,25));pending=runtime.pendingPages.get(expected);
        }
        if(!alive())return;
        if(!pending||pageIdentityScope(latest.current.current)!==expected||!await pending.save()||pending.isDirty()){
          fail(t('CloseSaveFailed','Save did not complete. Records remain open; review this form. Earlier successful saves remain saved.'));return;
        }
      }
      if(!alive())return;
      const fallback=closeFallback(host.items,keys,original)??(openRecordKey(latest.current.current)!==openRecordKey(original)?original:null);
      const discardScopes=new Set<string>();
      for(const entry of targets)if(decisions[openRecordKey(entry)]==='discard')for(const s of openRecordScopes(entry))discardScopes.add(s);
      if(fallback){
        const url=new URL(buildAppUrl(fallback),location.origin);
        const result=await latest.current.app.urlNavigation.resolveSaved(url.pathname,url.search,abort.signal);
        if(!alive())return;
        if(!result.ok||!await latest.current.app.urlNavigation.navigateForClose(result.navigation,discardScopes)){fail(t('CloseFallbackFailed','The next page is unavailable. Records and unsaved drafts remain open.'));return;}
      }
      if(!alive())return;
      const closedScopes=new Set(targets.flatMap(entry=>[...openRecordScopes(entry)]));
      for(const [key,draft] of runtime.retainedDrafts??[])if(closedScopes.has(draft.pageScope))runtime.retainedDrafts?.delete(key);
      host.remove(keys);
      requestAnimationFrame(()=>document.querySelector<HTMLElement>('.app-record-locations button[aria-current="true"],.app-breadcrumbs button')?.focus());
    } catch(error){if(alive())fail(error instanceof Error?error.message:t('CloseFailed','Records could not be closed.'));}
    finally{host.app.urlNavigation.endClose();running.current=false;if(!abort.signal.aborted){setBusy(false);setChoices(null);}}
  }
  return {busy,message,requestClose,choices,resolve};
}
