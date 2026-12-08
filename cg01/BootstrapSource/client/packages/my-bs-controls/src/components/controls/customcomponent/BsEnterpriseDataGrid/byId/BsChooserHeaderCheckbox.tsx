import {useEffect,useRef} from 'react';
import type {BsChooserCheckState} from './bsChooserInteractions';
/** Native checkbox announces mixed selection to screen readers and paints true indeterminate. */
export function BsChooserHeaderCheckbox({state,disabled=false,label,onChange}:{state:BsChooserCheckState;disabled?:boolean;label:string;onChange:(checked:boolean)=>void}){
  const ref=useRef<HTMLInputElement>(null);
  useEffect(()=>{if(ref.current)ref.current.indeterminate=state==='mixed';},[state]);
  return <input ref={ref} type="checkbox" aria-label={label} aria-checked={state==='mixed'?'mixed':state==='all'}
    checked={state==='all'} disabled={disabled} onChange={event=>onChange(event.target.checked)}/>;
}
