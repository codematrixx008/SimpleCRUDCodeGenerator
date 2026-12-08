import {useCallback,useId,useLayoutEffect,useMemo,useRef} from 'react';
import {employeeEnvironment} from '../config/runtimeEnv';
import {previewColumnsForSurface} from './previewBindings';
import {useAppPreviewPort} from './AppPreviewHost';
import type {PreviewGridEvent,PreviewRuntimeOptions,PreviewSurface} from './previewBinding.types';

/** One binding hook for application GridId lists. */
export function useGridPreview(surface:PreviewSurface,options:PreviewRuntimeOptions={}){
 const port=useAppPreviewPort(),source=useId();
 const surfaceKey=JSON.stringify(surface);
 const runtime=useRef({surface,options});runtime.current={surface,options};
 const previewByColumnId=useMemo(()=>previewColumnsForSurface(surface),[surfaceKey]);
 // Explicit cleanup when the same mounted viewer changes GridId or Household owner.
 useLayoutEffect(()=>()=>port.closeSource(source),[port,source,surfaceKey,JSON.stringify(options.contextIds)]);
 const request=useCallback((event:PreviewGridEvent)=>port.request(source,event,runtime.current.surface,runtime.current.options),[port,source]);
 const enter=useCallback((event:PreviewGridEvent)=>port.hoverStart(source,event,runtime.current.surface,runtime.current.options),[port,source]);
 const leave=useCallback((event:{rowId:string;previewKey:string;reason?:'leave'|'navigate'})=>port.hoverEnd(source,event),[port,source]);
 const candidate=useCallback((event:PreviewGridEvent)=>port.warm(source,event,runtime.current.surface,runtime.current.options),[port,source]);
 const visible=useCallback((batch:{viewKey:string;requests:PreviewGridEvent[]})=>port.visible(source,batch,runtime.current.surface,runtime.current.options),[port,source]);
 const callbacks={onRecordPreviewRequest:request,
   ...(employeeEnvironment.recordPreviewPrefetchMode==='visible-limited'?{onRecordPreviewVisibleCandidates:visible}:{}),
   ...(employeeEnvironment.recordPreviewPrefetchMode!=='off'?{onRecordPreviewPrefetchCandidate:candidate,onRecordPreviewPrefetchCancel:port.cancelWarm}:{}),
   ...(employeeEnvironment.recordPreviewHoverEnabled?{onRecordPreviewHoverStart:enter,onRecordPreviewHoverEnd:leave}:{}),
 };
 return {previewByColumnId,callbacks};
}
