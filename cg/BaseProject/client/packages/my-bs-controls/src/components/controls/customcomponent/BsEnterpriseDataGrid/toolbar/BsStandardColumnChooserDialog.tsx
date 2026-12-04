import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import {useEffect,useId,useRef,useState,type DragEvent} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown,ArrowUp,Columns3,GripVertical,RotateCcw,X} from 'lucide-react';
import type {BsEnterpriseColumnConfig,BsEnterpriseGridState} from '../core/types';
import {bsChooserBulk,bsChooserCheckState,bsChooserDragGroup,bsChooserDrop,bsChooserStep} from '../byId/bsChooserInteractions';
import {BsChooserHeaderCheckbox} from '../byId/BsChooserHeaderCheckbox';
import '../byId/BsGridColumnChooserDialog.css';

interface Props {
  title:string;
  columns:BsEnterpriseColumnConfig[];
  current:BsEnterpriseGridState;
  onApply:(next:Pick<BsEnterpriseGridState,'columns'|'columnOrder'>)=>void;
  onClose:()=>void;
}
type DropPosition={target:string;side:'before'|'after'};
/** Normal and Section grids retain their string / UUID column identifiers. */
export function BsStandardColumnChooserDialog({title,columns,current,onApply,onClose}:Props){
  const uiText = useBsMessages();
  const byId=new Map(columns.map(c=>[c.id,c]));
  const defaultOrder=columns.map(c=>c.id);
  const allowed=new Set(defaultOrder);
  const eligible=columns.filter(c=>c.hideable!==false).map(c=>c.id);
  const initialOrder=[...new Set([...(current.columnOrder??[]).filter(id=>allowed.has(id)),...defaultOrder])];
  const initialVisible=initialOrder.filter(id=>current.columns[id]?.visible!==false||byId.get(id)?.hideable===false);
  const [order,setOrder]=useState<string[]>(()=>[...initialVisible,...initialOrder.filter(id=>!initialVisible.includes(id))]);
  const [visible,setVisible]=useState<string[]>(initialVisible);
  const [marked,setMarked]=useState<string[]>([]);
  const [tab,setTab]=useState<'select'|'arrange'>('select');
  const [error,setError]=useState('');
  const [dropPosition,setDropPosition]=useState<DropPosition|null>(null);
  const [draggingCount,setDraggingCount]=useState(0);
  const dragging=useRef<string[]>([]);
  const ref=useRef<HTMLDivElement>(null);
  const titleId=useId();
  const selected=order.filter(id=>visible.includes(id));
  const selectedMovable=selected.filter(id=>eligible.includes(id));
  const movement=marked.filter(id=>selected.includes(id));
  useEffect(()=>{
    const prior=document.activeElement as HTMLElement|null;ref.current?.focus();
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();onClose();}};
    document.addEventListener('keydown',key);
    return()=>{document.removeEventListener('keydown',key);prior?.focus();};
  },[onClose]);
  const toggle=(id:string,checked:boolean)=>{
    if(!eligible.includes(id))return;
    setVisible(old=>bsChooserBulk(old,[id],checked));
    if(checked)setOrder(old=>[...old.filter(value=>value!==id),id]);
    else setMarked(old=>old.filter(value=>value!==id));
    setError('');
  };
  const bulk=(checked:boolean)=>{
    setVisible(old=>bsChooserBulk(old,eligible,checked));
    if(!checked)setMarked(old=>old.filter(id=>!eligible.includes(id)));
    else setOrder(old=>{const alreadyVisible=old.filter(id=>visible.includes(id));const newlyEnabled=eligible.filter(id=>!visible.includes(id));return [...alreadyVisible,...newlyEnabled,...old.filter(id=>!visible.includes(id)&&!newlyEnabled.includes(id))];});
    setError('');
  };
  const changeSelectedOrder=(next:string[])=>setOrder(old=>[...next,...old.filter(id=>!visible.includes(id))]);
  const shift=(direction:-1|1)=>changeSelectedOrder(bsChooserStep(selected,movement,direction));
  const startDrag=(event:DragEvent<HTMLDivElement>,id:string)=>{
    dragging.current=bsChooserDragGroup(selected,movement,id);
    setDraggingCount(dragging.current.length);
    if(!movement.includes(id))setMarked([]);
    event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',id);
  };
  const dragOver=(event:DragEvent<HTMLDivElement>,target:string)=>{
    event.preventDefault();event.dataTransfer.dropEffect='move';
    const rect=event.currentTarget.getBoundingClientRect();
    setDropPosition({target,side:event.clientY<rect.top+rect.height/2?'before':'after'});
  };
  const endDrag=()=>{dragging.current=[];setDropPosition(null);setDraggingCount(0);};
  const drop=(event:DragEvent<HTMLDivElement>,target:string)=>{
    event.preventDefault();const rect=event.currentTarget.getBoundingClientRect();
    const side=event.clientY<rect.top+rect.height/2?'before':'after';
    changeSelectedOrder(bsChooserDrop(selected,dragging.current,target,side));endDrag();
  };
  const reset=()=>{
    setOrder([...defaultOrder]);
    setVisible(columns.filter(c=>c.visible!==false||c.hideable===false).map(c=>c.id));
    setMarked([]);setError('');setDropPosition(null);
  };
  const apply=()=>{
    if(!selectedMovable.length){setError('Select at least one visible column.');return;}
    onApply({
      columns:Object.fromEntries(columns.map(c=>[c.id,{
        width:current.columns[c.id]?.width??c.width??160,
        pinned:current.columns[c.id]?.pinned??c.pinned??null,
        visible:visible.includes(c.id)||c.hideable===false,
      }])),
      columnOrder:order,
    });
    onClose();
  };
  return createPortal(<div className="bs-chooser-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)onClose();}}>
    <div className="bs-chooser-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={ref}>
      <header className="bs-chooser-header"><Columns3 size={19}/><div><h2 id={titleId}>{title} — Column Chooser</h2><small>Normal / Section grid</small></div><button type="button" title={uiText("Close", "Close")} aria-label="Close chooser" onClick={onClose}><X size={19}/></button></header>
      <div className="bs-chooser-tabs" role="tablist" aria-label="Column chooser tabs">
        <button type="button" role="tab" aria-selected={tab==='select'} onClick={()=>setTab('select')}>{uiText("SelectColumns", "Select Columns")}</button>
        <button type="button" role="tab" aria-selected={tab==='arrange'} onClick={()=>setTab('arrange')}>{uiText("ArrangeSelectedColumns", "Arrange Selected Columns")}</button>
      </div>
      {tab==='select'?<section className="bs-chooser-columns bs-standard-chooser-columns" role="tabpanel" aria-label="Select available columns">
        <div className="bs-chooser-pane-header">
          <BsChooserHeaderCheckbox label="Select or unselect all available columns" state={bsChooserCheckState(visible,eligible)} disabled={!eligible.length} onChange={bulk}/>
          <h3>Available Columns</h3><small>{visible.filter(id=>eligible.includes(id)).length}/{eligible.length} selected</small>
        </div>
        {columns.map(c=><label key={c.id} className={c.hideable===false?'bs-chooser-locked':''}>
          <input type="checkbox" disabled={c.hideable===false} checked={visible.includes(c.id)||c.hideable===false}
            onChange={event=>toggle(c.id,event.target.checked)}/><span>{c.headerName}</span>
        </label>)}
      </section>:<section className="bs-chooser-arrange" role="tabpanel" aria-label={uiText("ArrangeSelectedColumns", "Arrange Selected Columns")}>
        <div className="bs-chooser-arrange-heading">
          <BsChooserHeaderCheckbox label={uiText("ToggleColumnMoveSelection", "Mark or unmark all selected columns for movement")} state={bsChooserCheckState(movement,selected)} disabled={!selected.length} onChange={checked=>setMarked(checked?[...selected]:[])}/>
          <h3>{uiText("SelectedColumns", "Selected Columns")}</h3>
          <div className="bs-chooser-arrange-actions">
            <button type="button" title={uiText("MoveMarkedColumnsUp", "Move marked columns up")} aria-label={uiText("MoveMarkedColumnsUp", "Move marked columns up")} disabled={!selected.some((id,index)=>movement.includes(id)&&index>0&&!movement.includes(selected[index-1]))} onClick={()=>shift(-1)}><ArrowUp size={17}/></button>
            <button type="button" title={uiText("MoveMarkedColumnsDown", "Move marked columns down")} aria-label={uiText("MoveMarkedColumnsDown", "Move marked columns down")} disabled={!selected.some((id,index)=>movement.includes(id)&&index<selected.length-1&&!movement.includes(selected[index+1]))} onClick={()=>shift(1)}><ArrowDown size={17}/></button>
          </div>
        </div>
        <p aria-live="polite">{draggingCount?`${draggingCount} column${draggingCount===1?'':'s'} moving — drop before or after a row.`:'Check one or more columns, then use Up/Down or drag a marked row to move the group.'}</p>
        {selected.map((id,index)=><div key={id} className={`bs-chooser-arrange-row ${movement.includes(id)?'bs-chooser-movement-marked':''} ${dropPosition?.target===id?`bs-chooser-drop-${dropPosition.side}`:''}`}
          draggable onDragStart={event=>startDrag(event,id)} onDragOver={event=>dragOver(event,id)} onDragLeave={()=>setDropPosition(null)} onDrop={event=>drop(event,id)} onDragEnd={endDrag}>
          <input type="checkbox" aria-label={`Mark ${byId.get(id)?.headerName??id} for movement`} checked={movement.includes(id)} onChange={event=>setMarked(old=>event.target.checked?[...new Set([...old,id])]:old.filter(value=>value!==id))}/>
          <GripVertical size={17}/><span>{byId.get(id)?.headerName??id}</span><small>{index+1}</small>
        </div>)}
      </section>}
      {error&&<p className="bs-chooser-error" role="alert">{error}</p>}
      <footer className="bs-chooser-footer"><button type="button" onClick={reset}><RotateCcw size={15}/> {uiText("Reset", "Reset")}</button><div><button type="button" onClick={onClose}>{uiText("Cancel", "Cancel")}</button><button type="button" className="bs-chooser-primary" disabled={!selectedMovable.length} onClick={apply}>{uiText("ApplyColumns", "Apply Columns")}</button></div></footer>
    </div>
  </div>,document.body);
}
