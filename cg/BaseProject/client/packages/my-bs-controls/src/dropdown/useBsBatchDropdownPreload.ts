import {useCallback,useEffect,useState} from 'react';
import {useBsDropdownRuntime} from './BsDropdownSourceProvider';
import type {BsDropdownFilters,BsDropdownItem} from './types';

/** Form-load preload of many independent batch sources; one coalesced HTTP call. */
export function useBsBatchDropdownPreload(keys:readonly string[], filters:Record<string,BsDropdownFilters> = {}) {
  const {loadBatchItem}=useBsDropdownRuntime();
  const keysString=[...new Set(keys.map(x=>x.toLowerCase().trim()).filter(Boolean))].join(',');
  const filtersString=JSON.stringify(filters);
  const [revision,setRevision]=useState(0);
  const [state,setState]=useState<{key:string;data:Record<string,BsDropdownItem[]>;loading:boolean;error:Error|null}>(
    {key:'',data:{},loading:false,error:null});
  const requestKey=`${keysString}|${filtersString}|${revision}`;
  useEffect(()=>{
    const ac=new AbortController();
    const selected=keysString?keysString.split(','):[];
    if(!selected.length){setState({key:requestKey,data:{},loading:false,error:null});return ()=>ac.abort();}
    setState({key:requestKey,data:{},loading:true,error:null});
    const scoped=JSON.parse(filtersString) as Record<string,BsDropdownFilters>;
    void Promise.all(selected.map(async key=>[key,await loadBatchItem(key,scoped[key]??{},ac.signal)] as const))
      .then(entries=>{if(!ac.signal.aborted)setState({key:requestKey,data:Object.fromEntries(entries),loading:false,error:null});})
      .catch(error=>{if(!ac.signal.aborted)setState({key:requestKey,data:{},loading:false,error:error instanceof Error?error:new Error(String(error))});});
    return ()=>ac.abort();
  },[requestKey,keysString,filtersString,loadBatchItem]);
  const refresh=useCallback(()=>setRevision(n=>n+1),[]);
  return state.key===requestKey?{...state,refresh}:{data:{},loading:Boolean(keysString),error:null,refresh};
}
