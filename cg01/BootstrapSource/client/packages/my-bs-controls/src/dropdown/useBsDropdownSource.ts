import {useCallback,useEffect,useRef,useState} from 'react';
import {useBsDropdownRuntime} from './BsDropdownSourceProvider';
import {bsDropdownOptions,bsFilterParent} from './registry';
import type {BsDropdownItem,BsDropdownResolved,BsDropdownSourceConfig} from './types';

/** Hook returns plain DropdownOption[]; JSX stays explicit <BsDropdownControl options={...}/>. */
export function useBsDropdownSource(config:BsDropdownSourceConfig, args: {
  parentValue?:string|number|null;
  selectedValue?:string;
  enabled?:boolean;
  onChange?:(value:string)=>void;
  resetOnParentChange?:boolean;
} = {}): BsDropdownResolved {
  const runtime=useBsDropdownRuntime();
  const sourceKey=config.sourceKey??'';
  const mode=config.loadingMode??'server';
  const type=config.sourceType;
  const parent=config.dependsOn;
  const parentValue=args.parentValue;
  const ready=args.enabled!==false && (!parent || (parentValue!==undefined&&parentValue!==null&&parentValue!==''));
  const [state,setState]=useState<{key:string;rows:BsDropdownItem[];loading:boolean;error:Error|null}>({key:'',rows:[],loading:false,error:null});
  const [revision,setRevision]=useState(0);
  const selectedRef=useRef(args.selectedValue);
  selectedRef.current=args.selectedValue;
  const changeRef=useRef(args.onChange);
  changeRef.current=args.onChange;
  const previousParent=useRef(parentValue);
  useEffect(()=>{
    if(previousParent.current !== parentValue){
      previousParent.current=parentValue;
      if(args.resetOnParentChange!==false && changeRef.current)changeRef.current('');
    }
  },[parentValue,args.resetOnParentChange]);
  const selectedKey=type==='appChoice'?(args.selectedValue??''):'';
  const filterValue=parent && mode==='server' && ready ? String(parentValue) : '';
  const requestKey=`${type}|${sourceKey}|${filterValue}|${selectedKey}|${args.enabled!==false}|${revision}`;
  const refresh=useCallback(async()=>{setRevision(n=>n+1);},[]);
  const shouldFetch=args.enabled!==false && (mode==='client' || ready);
  useEffect(()=>{
    const ac=new AbortController();
    if(type==='static') {setState({key:requestKey,rows:[],loading:false,error:null});return ()=>ac.abort();}
    // Client mode fetches all options once per mounted field; only display is filtered by the parent.
    if(!shouldFetch){
      setState({key:requestKey,rows:[],loading:false,error:null});
      return ()=>ac.abort();
    }
    const filters=parent&&mode==='server'?{[parent.filterName]:parentValue!}:{};
    setState({key:requestKey,rows:[],loading:true,error:null});
    const request={sourceKey,filters,selectedValue:selectedRef.current,signal:ac.signal};
    const task=type==='batch'?runtime.loadBatchItem(sourceKey,filters,ac.signal):runtime.loadSource(type,request);
    void task.then(rows=>{if(!ac.signal.aborted)setState({key:requestKey,rows,loading:false,error:null});})
      .catch(e=>{if(!ac.signal.aborted)setState({key:requestKey,rows:[],loading:false,error:e instanceof Error?e:new Error(String(e))});});
    return ()=>ac.abort();
  },[requestKey,runtime,sourceKey,type,mode,filterValue,shouldFetch,parent?.filterName]);
  // Keep the UI disabled during a parent change; stale rows never flash while the next request loads.
  const current=state.key===requestKey?state:{rows:[],loading:ready,error:null};
  const rows=parent && ready && parentValue!==undefined && parentValue!==null && parentValue!==''
    ? bsFilterParent(current.rows,parent.parentKey,parentValue):parent?[]:current.rows;
  const options=type==='static'?config.options??[]:bsDropdownOptions(rows,config);
  return {items:rows,options,loading:current.loading,error:current.error,disabled:!ready,refresh};
}
