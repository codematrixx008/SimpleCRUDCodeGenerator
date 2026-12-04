import type { BsRecordPreviewConfig } from 'my-bs-controls';
import type { PreviewBinding, PreviewGridEvent, PreviewRuntimeOptions, PreviewSurface, ResolvedPreview } from './previewBinding.types';

function matches(rule:PreviewBinding,surface:PreviewSurface){
  return rule.surface===surface.surface &&
    rule.gridId===surface.gridId;
}
/** Exact match only; unknown surface/column/key or missing record ID creates no popup or request. */
export function findPreviewBinding(surface:PreviewSurface,columnId:string|number,bindings:readonly PreviewBinding[]){
 const matchesHere=bindings.filter(rule=>matches(rule,surface)&&rule.columnId===String(columnId)&&rule.enabled?.()!==false);
 if(matchesHere.length>1)throw Error(`Duplicate preview binding: ${JSON.stringify(surface)} / ${columnId}`);
 return matchesHere[0]??null;
}
export function resolvePreviewEvent(surface:PreviewSurface,event:PreviewGridEvent,options:PreviewRuntimeOptions,userScopeKey:string,bindings:readonly PreviewBinding[]):ResolvedPreview|null{
 if(!event.anchorEl?.isConnected)return null;
 const rule=findPreviewBinding(surface,event.columnId,bindings);
 if(!rule||event.previewKey!==rule.config.key)return null;
 const recordId=rule.getRecordId(event);
 if(!recordId || !recordId.trim())return null;
 const result=rule.resolve({event,recordId,options,userScopeKey});
 if(!result||result.selection.key!==rule.config.key||!result.selection.anchorEl?.isConnected||!result.selection.identity)return null;
 return result;
}
export function collectPreviewColumns(surface:PreviewSurface,bindings:readonly PreviewBinding[]):Readonly<Record<number,BsRecordPreviewConfig>>{
 const columns:Record<number,BsRecordPreviewConfig>={};
 for(const rule of bindings){if(!matches(rule,surface)||rule.enabled?.()===false||surface.gridId===undefined)continue;
  const id=Number(rule.columnId);if(!Number.isSafeInteger(id)||id<=0||String(id)!==rule.columnId)continue;
  if(Object.hasOwn(columns,id))throw Error(`Duplicate preview columns on ${JSON.stringify(surface)}: ${id}`);
  columns[id]=rule.config;
 }
 return columns;
}
