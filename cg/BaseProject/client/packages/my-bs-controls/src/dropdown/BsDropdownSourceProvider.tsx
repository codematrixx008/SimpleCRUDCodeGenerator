import {createContext, useCallback, useContext, useMemo, useRef, type ReactNode} from 'react';
import {bsMergeBatchFilters, createBsDropdownRegistry} from './registry';
import type {BsDropdownBatchLoader, BsDropdownFilters, BsDropdownItem, BsDropdownLoadRequest, BsDropdownLoaders} from './types';

type Pending = {
  key: string;
  filters: BsDropdownFilters;
  signal: AbortSignal;
  resolve: (rows: BsDropdownItem[]) => void;
  reject: (error: unknown) => void;
};
type Runtime = {
  loadBatchItem: (key:string,filters:BsDropdownFilters,signal:AbortSignal) => Promise<BsDropdownItem[]>;
  loadSource: (type:string,request:BsDropdownLoadRequest) => Promise<BsDropdownItem[]>;
};
const Context=createContext<Runtime|null>(null);
export function useBsDropdownRuntime(): Runtime {
  const value=useContext(Context);
  if(!value) throw new Error('useBsDropdownSource must be inside BsDropdownSourceProvider.');
  return value;
}

/** No singleton state, no implicit cache. One microtask may combine independent batch dropdowns. */
export function BsDropdownSourceProvider({batchLoader,loaders={},children}: {
  batchLoader?:BsDropdownBatchLoader;
  loaders?:BsDropdownLoaders;
  children:ReactNode;
}) {
  const loadersRef=useRef(loaders);
  loadersRef.current=loaders;
  const batchRef=useRef(batchLoader);
  batchRef.current=batchLoader;
  const pending=useRef<Pending[]>([]);
  const scheduled=useRef(false);
  const flush=useCallback(()=>{
    scheduled.current=false;
    const jobs=pending.current;
    pending.current=[];
    const active=jobs.filter(j=>!j.signal.aborted);
    jobs.filter(j=>j.signal.aborted).forEach(j=>j.resolve([]));
    if(!active.length)return;
    const loader=batchRef.current;
    if(!loader){active.forEach(j=>j.reject(new Error('No batchLoader registered in BsDropdownSourceProvider.')));return;}
    const keys=[...new Set(active.map(j=>j.key))];
    const filters=bsMergeBatchFilters(active.map(j=>({key:j.key,filters:j.filters})));
    const ac=new AbortController();
    void loader(keys,filters,ac.signal).then(grouped=>{
      for(const job of active) {
        if(job.signal.aborted){job.resolve([]);continue;}
        job.resolve(grouped[job.key]??[]);
      }
    }).catch(error=>active.forEach(j=>j.signal.aborted?j.resolve([]):j.reject(error)));
  },[]);
  const loadBatchItem=useCallback((key:string,filters:BsDropdownFilters,signal:AbortSignal)=>{
    if(signal.aborted)return Promise.resolve([]);
    return new Promise<BsDropdownItem[]>((resolve,reject)=>{
      pending.current.push({key:key.toLowerCase(),filters,signal,resolve,reject});
      if(!scheduled.current){scheduled.current=true;queueMicrotask(flush);}
    });
  },[flush]);
  const loadSource=useCallback((type:string,request:BsDropdownLoadRequest)=>{
    const registry=createBsDropdownRegistry(loadersRef.current);
    const loader=registry[type];
    if(!loader)return Promise.reject(new Error(`Dropdown source type '${type}' is not registered.`));
    return loader(request);
  },[]);
  const runtime=useMemo(()=>({loadBatchItem,loadSource}),[loadBatchItem,loadSource]);
  return <Context.Provider value={runtime}>{children}</Context.Provider>;
}
