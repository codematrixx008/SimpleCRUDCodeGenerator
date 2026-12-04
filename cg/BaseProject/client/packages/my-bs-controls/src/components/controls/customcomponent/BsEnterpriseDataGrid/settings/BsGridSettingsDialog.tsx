import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import {useEffect,useId,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {RotateCcw,Settings2,X} from 'lucide-react';
import type {BsEnterpriseGridAppearance,BsEnterpriseGridState} from '../core/types';
import {BS_GRID_APPEARANCE_DEFAULTS,useBsGlobalGridAppearance} from './bsGridAppearanceDefaults';
import './BsGridSettingsDialog.css';

type Common={title:string;onClose:()=>void;defaultVerticalAlign?:'top'|'middle'|'bottom'};
type Props=Common & (
  {scope?:'grid';current:BsEnterpriseGridState;onApply:(next:Pick<BsEnterpriseGridState,'appearance'|'appearanceMode'>)=>void} |
  {scope:'application';current?:never;onApply:(next:BsEnterpriseGridAppearance)=>void;onReset?:()=>void}
);
/** ONE appearance-only dialog, with separate application-default and per-grid persistence. */
export function BsGridSettingsDialog(props:Props){
  const uiText = useBsMessages();
  const {title,onClose,defaultVerticalAlign='top'}=props;
  const isApplication=props.scope==='application';
  const current=isApplication?undefined:props.current;
  const configuredGlobal=useBsGlobalGridAppearance();
  const original={...BS_GRID_APPEARANCE_DEFAULTS,verticalAlign:defaultVerticalAlign};
  const global=configuredGlobal??original;
  const legacyCustom=!isApplication&&current?.appearanceMode===undefined&&Boolean(current?.appearance)&&Object.entries(original).some(([key,value])=>current?.appearance?.[key as keyof BsEnterpriseGridAppearance]!==value);
  const [custom,setCustom]=useState(isApplication||current?.appearanceMode==='custom'||legacyCustom);
  const [appearance,setAppearance]=useState<BsEnterpriseGridAppearance>(()=>isApplication?{...global}:{...global,...(current?.appearanceMode==='custom'||legacyCustom?current?.appearance:{})});
  const dialogRef=useRef<HTMLDivElement>(null);
  const headingId=useId();
  const fieldId=useId();
  useEffect(()=>{const prior=document.activeElement as HTMLElement|null;dialogRef.current?.focus();const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose();}};document.addEventListener('keydown',onKey);return()=>{document.removeEventListener('keydown',onKey);prior?.focus();};},[onClose]);
  const choose=(value:boolean)=>{setCustom(value);if(!value)setAppearance({...global});};
  const update=<K extends keyof BsEnterpriseGridAppearance>(key:K,value:BsEnterpriseGridAppearance[K])=>{if(!isApplication)setCustom(true);setAppearance(prev=>({...prev,[key]:value}));};
  const reset=()=>{
    if (props.scope === 'application' && props.onReset) { props.onReset(); onClose(); return; }
    setAppearance({...((isApplication)?BS_GRID_APPEARANCE_DEFAULTS:global)});setCustom(isApplication);};
  const apply=()=>{
    if(props.scope==='application')props.onApply(appearance);
    else props.onApply({appearance:custom?appearance:global,appearanceMode:custom?'custom':'inherit'});
    onClose();
  };
  return createPortal(<div className="grid-settings-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}>
    <div className="grid-settings-dialog bs-appearance-only" role="dialog" aria-modal="true" aria-labelledby={headingId} ref={dialogRef} tabIndex={-1}>
      <header className="grid-settings-heading"><Settings2 size={25}/><h2 id={headingId}>{isApplication?'Application Grid Defaults':`${title} Grid Settings`}</h2><button type="button" aria-label="Close grid settings" onClick={onClose}><X size={24}/></button></header>
      <div className="grid-settings-body"><section className="grid-settings-appearance" aria-label="Grid appearance settings">
        <h3>Appearance</h3><p>{isApplication?'These defaults apply to grids without a custom appearance override.':'Column visibility and ordering are managed in the separate Column Chooser.'}</p>
        {!isApplication&&<fieldset><legend>Setting scope</legend><label><input type="radio" name={`${fieldId}-scope`} checked={!custom} onChange={()=>choose(false)}/>Use application defaults</label><label><input type="radio" name={`${fieldId}-scope`} checked={custom} onChange={()=>choose(true)}/>Customize this grid</label></fieldset>}
        <fieldset disabled={!custom}><legend>Row height</legend>{(['compact','normal','comfortable'] as const).map(d=><label key={d}><input type="radio" name={`${fieldId}-row-height`} checked={appearance.density===d} onChange={()=>update('density',d)}/>{d[0].toUpperCase()+d.slice(1)}</label>)}</fieldset>
        <fieldset disabled={!custom}><legend>Cell content</legend><label><input type="radio" name={`${fieldId}-cell-content`} checked={!appearance.cellWrap} onChange={()=>update('cellWrap',false)}/>Single line (truncate)</label><label><input type="radio" name={`${fieldId}-cell-content`} checked={appearance.cellWrap} onChange={()=>update('cellWrap',true)}/>Multiple lines (wrap)</label></fieldset>
        <fieldset disabled={!custom}><legend>Cell vertical alignment</legend>{(['top','middle','bottom'] as const).map(v=><label key={v}><input type="radio" name={`${fieldId}-alignment`} checked={appearance.verticalAlign===v} onChange={()=>update('verticalAlign',v)}/>{v==='middle'?'Center (middle)':v[0].toUpperCase()+v.slice(1)}</label>)}</fieldset>
        <fieldset disabled={!custom}><legend>Grid lines</legend><label><input type="checkbox" checked={appearance.horizontalLines} onChange={e=>update('horizontalLines',e.target.checked)}/>Show horizontal lines</label><label><input type="checkbox" checked={appearance.verticalLines} onChange={e=>update('verticalLines',e.target.checked)}/>Show vertical lines</label></fieldset>
      </section></div>
      <footer className="grid-settings-footer"><button type="button" className="grid-settings-reset" onClick={reset}><RotateCcw size={18}/>{isApplication && !props.onReset ? 'Reset to built-in defaults' : 'Use application defaults'}</button><div><button type="button" onClick={onClose}>{uiText("Cancel", "Cancel")}</button><button type="button" className="grid-settings-apply" onClick={apply}>Apply settings</button></div></footer>
    </div>
  </div>,document.body);
}
