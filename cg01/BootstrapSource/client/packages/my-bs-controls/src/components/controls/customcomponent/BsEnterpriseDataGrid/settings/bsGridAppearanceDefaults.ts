import {useSyncExternalStore} from 'react';
import type {BsEnterpriseGridAppearance} from '../core/types';

export const BS_GRID_APPEARANCE_DEFAULTS:BsEnterpriseGridAppearance={density:'normal',cellWrap:false,horizontalLines:true,verticalLines:true,verticalAlign:'top'};
const KEY='ptsOffice:globalGridAppearance:v1';
const listeners=new Set<()=>void>();
function parse(value:string|null):BsEnterpriseGridAppearance|null{
  if(!value)return null;
  try{
    const raw=JSON.parse(value) as Partial<BsEnterpriseGridAppearance>;
    if(!raw||!['compact','normal','comfortable'].includes(raw.density??''))return null;
    if(typeof raw.cellWrap!=='boolean'||typeof raw.horizontalLines!=='boolean'||typeof raw.verticalLines!=='boolean')return null;
    if(!['top','middle','bottom'].includes(raw.verticalAlign??''))return null;
    return {...BS_GRID_APPEARANCE_DEFAULTS,...raw};
  }catch{return null;}
}
function loadSavedAppearance(): BsEnterpriseGridAppearance | null {
  if (typeof window === 'undefined') return null;
  try {
    return parse(window.localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
let current = loadSavedAppearance();
let sessionAppearance: BsEnterpriseGridAppearance | undefined;
export function getBsGlobalGridAppearance(){return sessionAppearance??current;}
export function setBsSessionGridAppearance(next: BsEnterpriseGridAppearance | undefined) {
  sessionAppearance = next;
  for (const listener of listeners) listener();
}
export function saveBsGlobalGridAppearance(next:BsEnterpriseGridAppearance){
  const valid=parse(JSON.stringify(next));if(!valid)throw Error('Invalid application grid appearance');
  window.localStorage.setItem(KEY,JSON.stringify(valid));current=valid;for(const listener of listeners)listener();
}
export function subscribeBsGlobalGridAppearance(callback:()=>void){
  listeners.add(callback);
  if(typeof window!=='undefined'){
    const onStorage=(e:StorageEvent)=>{if(e.key!==KEY)return;current=parse(e.newValue);for(const listener of listeners)listener();};
    window.addEventListener('storage',onStorage);
    return()=>{listeners.delete(callback);window.removeEventListener('storage',onStorage);};
  }
  return()=>{listeners.delete(callback);};
}
export function useBsGlobalGridAppearance(){return useSyncExternalStore(subscribeBsGlobalGridAppearance,getBsGlobalGridAppearance,()=>null);}
