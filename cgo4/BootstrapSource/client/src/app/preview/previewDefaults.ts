import type {BsRecordPreviewConfig,BsRecordPreviewTrigger} from 'my-bs-controls';
import {employeeEnvironment} from '../config/runtimeEnv';
export function resolvePreviewColumns(columns:Readonly<Record<number,BsRecordPreviewConfig>>):Readonly<Record<number,BsRecordPreviewConfig>>{
 return Object.fromEntries(Object.entries(columns).map(([id,value])=>{
  const trigger:BsRecordPreviewTrigger=value.trigger??(employeeEnvironment.recordPreviewHoverEnabled?'icon-and-hover':'icon-click');
  return [id,{...value,trigger,...(employeeEnvironment.recordPreviewPrefetchMode!=='off'?{prefetch:{...value.prefetch,mode:employeeEnvironment.recordPreviewPrefetchMode}}:{})}];
 }));
}
