import {useEffect,useState} from 'react';
import {activateDesignTab,emptyDesignerTabs,parseDesignerTabs,reconcileDesignTabs,type DesignerTabsState} from '../model/designerDocumentTabs';
import {designerTabsKey} from '../model/designerWorkspaceStorage';
import type {Doc} from '../types/model';
export function useDesignerDocumentTabs(doc:Doc,workspaceId:string,initialKey:string|null){
  const key=designerTabsKey(workspaceId);
  const [initial]=useState(()=>{try{const raw=localStorage.getItem(key);if(raw!==null)return {state:reconcileDesignTabs(parseDesignerTabs(raw),new Set(doc.pages.map(p=>p.id))),error:false};}catch{return {state:initialKey?activateDesignTab(emptyDesignerTabs(),initialKey):emptyDesignerTabs(),error:true};}return {state:initialKey?activateDesignTab(emptyDesignerTabs(),initialKey):emptyDesignerTabs(),error:false};});
  const [state,setState]=useState<DesignerTabsState>(initial.state);
  const [storageError,setStorageError]=useState(initial.error);
  useEffect(()=>{if(storageError)return;try{localStorage.setItem(key,JSON.stringify(state));}catch{setStorageError(true);}},[state,key,storageError]);
  const checkpoint=(next:DesignerTabsState):boolean=>{
    setState(next);
    try{localStorage.setItem(key,JSON.stringify(next));setStorageError(false);return true;}catch{setStorageError(true);return false;}
  };
  return {state,setState,storageError,checkpoint};
}
