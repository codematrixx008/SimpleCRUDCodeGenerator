import { useBsMessages } from '../../../../../localization/BsMessagesProvider';
import {useEffect,useId,useMemo,useRef,useState,type DragEvent} from 'react';
import {createPortal} from 'react-dom';
import {ArrowDown,ArrowUp,Columns3,GripVertical,RotateCcw,X} from 'lucide-react';
import type {BsGridChooserMetadata,GridChooserPreference} from './BsGridByIdProvider';
import {bsGridColumnDefaults,bsToggleGridColumn} from './bsGridChooserDraft';
import {bsChooserBulk,bsChooserCheckState,bsChooserDragGroup,bsChooserDrop,bsChooserStep} from './bsChooserInteractions';
import {BsChooserHeaderCheckbox} from './BsChooserHeaderCheckbox';
import './BsGridColumnChooserDialog.css';

interface Props {
  metadata:BsGridChooserMetadata;
  gridName?:string;
  /** When false, only Arrange Selected Columns is available. */
  showSelectColumnsTab?:boolean;
  current:GridChooserPreference;
  /** Approved IDs from the current schema snapshot; no fetch during chooser interactions. */
  availableColumnIds?: readonly number[];
  onApply:(next:GridChooserPreference,resetToDefaults:boolean)=>Promise<void>;
  onClose:()=>void;
}
type DropPosition={target:number;side:'before'|'after'};
/** Numeric chooser: navigation, visible columns and movement marks have separate responsibilities. */
export function BsGridColumnChooserDialog({metadata,gridName,showSelectColumnsTab=true,current,availableColumnIds,onApply,onClose}:Props){
  const uiText = useBsMessages();
  const [activeTableId,setActiveTableId]=useState(metadata.Tables[0]?.TableId);
  const translate = useBsMessages();
  const columnLabel = (id: number, fallback: string) =>
    translate(metadata.GridId + '.' + id, translate('text.' + fallback, fallback), undefined, 'grid');
  const [draft,setDraft]=useState<number[]>(()=>[...current.VisibleColumnIds]);
  const [resetPending,setResetPending]=useState(false);
  const [marked,setMarked]=useState<number[]>([]);
  const [tab,setTab]=useState<'select'|'arrange'>(showSelectColumnsTab?'select':'arrange');
  const [error,setError]=useState('');
  const [saving,setSaving]=useState(false);
  const [dropPosition,setDropPosition]=useState<DropPosition|null>(null);
  const [draggingCount,setDraggingCount]=useState(0);
  const dragGroup=useRef<number[]>([]);
  const dialogRef=useRef<HTMLDivElement>(null);
  const titleId=useId();
  const table=metadata.Tables.find(item=>item.TableId===activeTableId);
  const eligible=useMemo(()=>new Map(metadata.Tables.flatMap(item=>item.Columns.filter(c=>c.Selectable && (!availableColumnIds || availableColumnIds.includes(c.ColumnId))).map(c=>[c.ColumnId,{...c,table:item.TableName}] as const))),[metadata,availableColumnIds]);
  const allIds=useMemo(()=>[...eligible.keys()],[eligible]);
  const displayed=draft.filter(id=>eligible.has(id));
  const moving=marked.filter(id=>displayed.includes(id));
  const tableIds=(item:typeof metadata.Tables[number])=>item.Columns.filter(c=>eligible.has(c.ColumnId)).map(c=>c.ColumnId);
  const currentTableIds=table?tableIds(table):[];

  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    dialogRef.current?.focus();
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape'&&!saving){event.preventDefault();onClose();}};
    document.addEventListener('keydown',onKey);
    return()=>{document.removeEventListener('keydown',onKey);previous?.focus();};
  },[onClose,saving]);
  const toggle=(id:number,checked:boolean)=>{
    if(!eligible.has(id))return;
    setDraft(prior=>bsToggleGridColumn(prior,id,checked));
    if(!checked)setMarked(prior=>prior.filter(value=>value!==id));
    setResetPending(false);setError('');
  };
  const bulk=(ids:number[],checked:boolean)=>{
    setDraft(prior=>bsChooserBulk(prior,ids,checked));
    if(!checked){const removed=new Set(ids);setMarked(prior=>prior.filter(id=>!removed.has(id)));}
    setResetPending(false);setError('');
  };
  const reset=()=>{
    if(showSelectColumnsTab){
      setResetPending(true);
      setDraft(bsGridColumnDefaults(metadata));
    } else {
      // Arrange-only mode must not silently reset a user's visible column selection.
      const currentSet=new Set(displayed);
      const defaultOrder=metadata.DefaultVisibleColumnIds.filter(id=>currentSet.has(id));
      const defaultSet=new Set(defaultOrder);
      setDraft([...defaultOrder,...displayed.filter(id=>!defaultSet.has(id))]);
      setResetPending(false);
    }
    setMarked([]);setError('');setDropPosition(null);
  };
  const shift=(direction:-1|1)=>{setResetPending(false);setDraft(prev=>bsChooserStep(prev,moving,direction));};
  const startDrag=(event:DragEvent<HTMLDivElement>,id:number)=>{
    const group=bsChooserDragGroup(displayed,moving,id);
    dragGroup.current=group;
    setDraggingCount(group.length);
    if(!moving.includes(id))setMarked([]);
    event.dataTransfer.effectAllowed='move';
    event.dataTransfer.setData('text/plain',String(id));
  };
  const dragOver=(event:DragEvent<HTMLDivElement>,target:number)=>{
    event.preventDefault();event.dataTransfer.dropEffect='move';
    const rect=event.currentTarget.getBoundingClientRect();
    setDropPosition({target,side:event.clientY<rect.top+rect.height/2?'before':'after'});
  };
  const finishDrag=()=>{dragGroup.current=[];setDropPosition(null);setDraggingCount(0);};
  const drop=(event:DragEvent<HTMLDivElement>,target:number)=>{
    event.preventDefault();
    const rect=event.currentTarget.getBoundingClientRect();
    const side=event.clientY<rect.top+rect.height/2?'before':'after';
    setResetPending(false);setDraft(prev=>bsChooserDrop(prev,dragGroup.current,target,side));
    finishDrag();
  };
  const apply=async()=>{
    if(!displayed.length){setError('Select at least one visible column.');return;}
    setSaving(true);setError('');
    try{
      const next:GridChooserPreference={
        VisibleColumnIds:displayed,
        Widths:Object.fromEntries(Object.entries(current.Widths??{}).filter(([key])=>displayed.includes(Number(key)))),
      };
      await onApply(next,resetPending);onClose();
    }catch(issue){setError(issue instanceof Error?issue.message:String(issue));}
    finally{setSaving(false);}
  };
  return createPortal(<div className="bs-chooser-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!saving)onClose();}}>
    <div className="bs-chooser-dialog" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} ref={dialogRef}>
      <header className="bs-chooser-header">
        <Columns3 size={19} aria-hidden="true"/>
        <div><h2 id={titleId}>{uiText("ChooseGridColumns", "Choose Grid Columns")}</h2><small>{gridName ?? metadata.Tables[0]?.TableLabel ?? `GridId: ${metadata.GridId}`}</small></div>
        <button type="button" aria-label={uiText("CloseColumnChooser", "Close column chooser")} title={uiText("Close", "Close")} onClick={onClose} disabled={saving}><X size={19}/></button>
      </header>
      <div className="bs-chooser-tabs" role="tablist" aria-label={uiText("ColumnChooserViews", "Column chooser views")}>
        {showSelectColumnsTab && <button type="button" role="tab" aria-selected={tab==='select'} onClick={()=>setTab('select')}>{uiText("SelectColumns", "Select Columns")}</button>}
        <button type="button" role="tab" aria-selected={tab==='arrange'} onClick={()=>setTab('arrange')}>{uiText("ArrangeSelectedColumns", "Arrange Selected Columns")}</button>
      </div>
      {showSelectColumnsTab && tab==='select' ? <div className="bs-chooser-panes" role="tabpanel" aria-label={uiText("SelectColumns", "Select Columns")}>
        <nav className="bs-chooser-tables" aria-label={uiText("AvailableTables", "Available tables")}>
          <div className="bs-chooser-pane-header">
            <BsChooserHeaderCheckbox label={uiText("ToggleAllTableColumns", "Select or unselect all tables' columns")} state={bsChooserCheckState(displayed,allIds)} disabled={saving||!allIds.length} onChange={checked=>bulk(allIds,checked)}/>
            <h3>{uiText("Tables", "Tables")}</h3>
          </div>
          {metadata.Tables.map(item=>{
            const ids=tableIds(item),count=ids.filter(id=>displayed.includes(id)).length;
            return <div className={`bs-chooser-table-row ${activeTableId===item.TableId?'bs-chooser-active':''}`} key={item.TableId}>
              <BsChooserHeaderCheckbox label={`Select or unselect all ${item.TableLabel??item.TableName} columns`} state={bsChooserCheckState(displayed,ids)} disabled={saving||!ids.length} onChange={checked=>bulk(ids,checked)}/>
              <button type="button" aria-current={activeTableId===item.TableId?'true':undefined} onClick={()=>setActiveTableId(item.TableId)}>
                <span>{item.TableLabel??item.TableName}</span><small>{count}/{ids.length} selected</small>
              </button>
            </div>;
          })}
        </nav>
        <section className="bs-chooser-columns" aria-label={uiText("EligibleColumns", "Eligible columns")}>
          <div className="bs-chooser-pane-header">
            <BsChooserHeaderCheckbox label={`Select or unselect all ${table?.TableLabel??table?.TableName??'table'} columns`} state={bsChooserCheckState(displayed,currentTableIds)} disabled={saving||!currentTableIds.length} onChange={checked=>bulk(currentTableIds,checked)}/>
            <h3>{table?.TableLabel??table?.TableName??'Table'} {uiText("Columns", "Columns")}</h3>
          </div>
          {table?.Columns.map(column=><label key={column.ColumnId} className={column.IsRowId?'bs-chooser-locked':''}>
            <input type="checkbox" checked={column.IsRowId||draft.includes(column.ColumnId)} disabled={!eligible.has(column.ColumnId)||saving}
              onChange={event=>toggle(column.ColumnId,event.target.checked)}/>
            <span>{columnLabel(column.ColumnId, column.ColumnHeader)}<small>ColumnId: {column.ColumnId}{column.IsRowId?' · Internal RowId':''}</small></span>
          </label>)}
        </section>
      </div> : <section className="bs-chooser-arrange" role="tabpanel" aria-label={uiText("ArrangeSelectedColumns", "Arrange Selected Columns")}>
        <div className="bs-chooser-arrange-heading">
          <BsChooserHeaderCheckbox label={uiText("ToggleColumnMoveSelection", "Mark or unmark all selected columns for movement")} state={bsChooserCheckState(moving,displayed)} disabled={saving||!displayed.length} onChange={checked=>setMarked(checked?[...displayed]:[])}/>
          <h3>{uiText("SelectedColumns", "Selected Columns")}</h3>
          <div className="bs-chooser-arrange-actions">
            <button type="button" aria-label={uiText("MoveMarkedColumnsUp", "Move marked columns up")} title={uiText("MoveMarkedColumnsUp", "Move marked columns up")} disabled={saving||!moving.length||!displayed.some((id,index)=>moving.includes(id)&&index>0&&!moving.includes(displayed[index-1]))} onClick={()=>shift(-1)}><ArrowUp size={17}/></button>
            <button type="button" aria-label={uiText("MoveMarkedColumnsDown", "Move marked columns down")} title={uiText("MoveMarkedColumnsDown", "Move marked columns down")} disabled={saving||!moving.length||!displayed.some((id,index)=>moving.includes(id)&&index<displayed.length-1&&!moving.includes(displayed[index+1]))} onClick={()=>shift(1)}><ArrowDown size={17}/></button>
          </div>
        </div>
        <p aria-live="polite">{draggingCount?`${draggingCount} column${draggingCount===1?'':'s'} moving — drop before or after a row.`:'Check one or more columns, then use Up/Down or drag a marked row to move the group.'}</p>
        {!showSelectColumnsTab && allIds.some(id=>!draft.includes(id)) && <div className="bs-chooser-arrange-heading">
          <span>{uiText('RestoreHiddenColumns', 'Restore hidden columns')}</span>
          {allIds.filter(id=>!draft.includes(id)).map(id=><button key={id} type="button" disabled={saving}
            onClick={()=>toggle(id,true)}>{columnLabel(id,eligible.get(id)?.ColumnHeader ?? String(id))}</button>)}
        </div>}
        {displayed.map((id,index)=><div key={id} className={`bs-chooser-arrange-row ${moving.includes(id)?'bs-chooser-movement-marked':''} ${dropPosition?.target===id?`bs-chooser-drop-${dropPosition.side}`:''}`}
          draggable={!saving} onDragStart={event=>startDrag(event,id)} onDragOver={event=>dragOver(event,id)} onDragLeave={()=>setDropPosition(null)} onDrop={event=>drop(event,id)} onDragEnd={finishDrag}>
          <input type="checkbox" aria-label={uiText('grid.markColumn','Mark {{label}} for movement',{label:columnLabel(id,eligible.get(id)?.ColumnHeader ?? String(id))})} checked={moving.includes(id)} disabled={saving}
            onChange={event=>setMarked(prev=>event.target.checked?[...new Set([...prev,id])]:prev.filter(value=>value!==id))}/>
          <GripVertical size={17} aria-hidden="true"/><span>{eligible.get(id)?.table} · {columnLabel(id, eligible.get(id)?.ColumnHeader ?? String(id))}</span><small>{index+1}</small>
        </div>)}
      </section>}
      {error&&<p role="alert" className="bs-chooser-error">{error}</p>}
      <footer className="bs-chooser-footer">
        <button type="button" onClick={reset} disabled={saving}><RotateCcw size={15}/> {uiText("Reset", "Reset")}</button>
        <div><button type="button" onClick={onClose} disabled={saving}>{uiText("Cancel", "Cancel")}</button>
          <button type="button" className="bs-chooser-primary" onClick={()=>void apply()} disabled={!displayed.length||saving}>{saving ? uiText('Applying','Applying…') : uiText('ApplyColumns','Apply Columns')}</button></div>
      </footer>
    </div>
  </div>,document.body);
}
