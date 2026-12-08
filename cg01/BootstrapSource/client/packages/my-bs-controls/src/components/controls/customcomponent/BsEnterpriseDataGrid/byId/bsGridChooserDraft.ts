import type {BsGridChooserMetadata} from './BsGridByIdProvider';

/** Pure draft operations: no persistent state is touched until Apply. */
export function bsToggleGridColumn(draft:number[],columnId:number,checked:boolean):number[]{
  return checked ? [...new Set([...draft,columnId])] : draft.filter(id=>id!==columnId);
}
export function bsGridColumnDefaults(metadata:BsGridChooserMetadata):number[]{
  const allowed=new Set(metadata.Tables.flatMap(table=>table.Columns.filter(c=>c.Selectable).map(c=>c.ColumnId)));
  return metadata.DefaultVisibleColumnIds.filter(id=>allowed.has(id));
}
export function bsValidateGridColumns(metadata:BsGridChooserMetadata,ids:number[]):void{
  const allowed=new Set(metadata.Tables.flatMap(table=>table.Columns.filter(c=>c.Selectable).map(c=>c.ColumnId)));
  if(!ids.length||ids.some(id=>!allowed.has(id))||new Set(ids).size!==ids.length){
    throw Error('Select at least one allowed visible column');
  }
}
