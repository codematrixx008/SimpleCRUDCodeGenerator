import { useRef } from 'react';
import type { BsFieldDefinition } from '../core/validation.types';
import { useBsValidatedControl } from './useBsValidatedControl';
import { useBsControlDefaults } from '../../components/controls/basecontrol/BsCommon/BsControlConfig';
export function useBsNativeField(options:BsFieldDefinition&{value?:unknown;onChange?:(value:any)=>void;showErrorMessages?:boolean}){
  const input=useRef<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null>(null);
  const defaults=useBsControlDefaults();
  const showErrorMessages=options.showErrorMessages ?? defaults.showErrorMessages;
  const id=options.id??`field-${options.fieldName}`;
  const validation=useBsValidatedControl({...options,__focus:()=>input.current?.focus(),__element:()=>input.current},options.kind==='boolean'?'checkbox':options.kind==='string'?'text':options.kind??'text',id,options.value,false);
  return {ref:(element:HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement|null)=>{input.current=element;},
    id,invalid:validation.invalid,errorText:validation.error,
    showErrorMessages,
    visibleErrorText:showErrorMessages ? validation.error : undefined,
    descriptionId:showErrorMessages&&validation.error?`${id}-error`:undefined,
    onBlur:validation.blur,onChange:(value:unknown)=>{options.onChange?.(value);validation.observe(value);}};
}
