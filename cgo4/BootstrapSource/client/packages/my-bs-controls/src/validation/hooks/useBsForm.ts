import { useEffect, useRef, useSyncExternalStore } from 'react';
import { BsFormCoordinator, type UseBsFormOptions } from './BsFormCoordinator';
export function useBsForm<T extends object>(options:UseBsFormOptions<T>):BsFormCoordinator<T>{
  const ref=useRef<BsFormCoordinator<T> | undefined>(undefined);
  if(!ref.current)ref.current=new BsFormCoordinator(options);else ref.current.setOptions(options);
  const form=ref.current;useSyncExternalStore(form.subscribe,form.getSnapshot,form.getSnapshot);
  const signature=JSON.stringify([options.fields,options.values],(_key,value)=>typeof value==='function'?value.toString():value instanceof RegExp?`${value.source}/${value.flags}`:value);
  useEffect(()=>{form.refresh();},[form,signature]);
  return form;
}
export type { UseBsFormOptions } from './BsFormCoordinator';
