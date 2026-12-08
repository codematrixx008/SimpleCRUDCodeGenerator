import { useEffect,useId,useMemo,useRef,type ReactNode,type Key } from 'react';
import { BsFormContext,type BsFormContextValue } from '../../forms/BsFormContext';
import type { BsFieldChangeMeta,BsFormFieldAdapters } from '../../components/controls/basecontrol/BsCommon/BsFormBinding';
import type { BsFormCoordinator } from '../hooks/BsFormCoordinator';
export interface BsLegacyFormProviderProps<T extends object>{
  values:T; errors?:Partial<Record<Extract<keyof T,string>,ReactNode>>;
  onFieldChange:<K extends Extract<keyof T,string>>(fieldName:K,value:T[K],meta:BsFieldChangeMeta)=>void;
  onFieldBlur?:(fieldName:Extract<keyof T,string>)=>void;
  fieldAdapters?:BsFormFieldAdapters<T>; form?:never;
}
export type BsFormProviderProps<T extends object>=(BsLegacyFormProviderProps<T>|{
  form:BsFormCoordinator<T>;values?:never;errors?:never;onFieldChange?:never;onFieldBlur?:never;
  fieldAdapters?:BsFormFieldAdapters<T>;
})&{idPrefix?:string;recordKey?:Key;children:ReactNode};
export function BsFormProvider<T extends object>(props:BsFormProviderProps<T>){
  const instance=useId(),{idPrefix='bs-form',recordKey,children}=props;
  const form=props.form;
  const formKey=form?.options.recordKey;
  const lifetime=useRef({recordKey,formKey,revision:0,alive:true});
  if(!Object.is(lifetime.current.recordKey,recordKey)||!Object.is(lifetime.current.formKey,formKey)){lifetime.current.recordKey=recordKey;lifetime.current.formKey=formKey;lifetime.current.revision++;}
  const revision=lifetime.current.revision;
  useEffect(()=>{lifetime.current.alive=true;return()=>{lifetime.current.alive=false;};},[]);
  const context=useMemo<BsFormContextValue>(()=>({
    values:(form?form.getValues():props.values) as Record<string,unknown>,
    errors:form?form.errors:props.errors,
    fieldAdapters:props.fieldAdapters as BsFormContextValue['fieldAdapters'],
    onFieldChange:form?(name,value,meta)=>form.options.onFieldChange?.(name,value,meta):props.onFieldChange as BsFormContextValue['onFieldChange'],
    onFieldBlur:form?name=>form.blur(name):props.onFieldBlur as BsFormContextValue['onFieldBlur'],
    idPrefix,instance,isCurrent:()=>lifetime.current.alive&&lifetime.current.revision===revision,form,
  }),[form,form?.getSnapshot(),props.values,props.errors,props.onFieldChange,props.onFieldBlur,props.fieldAdapters,idPrefix,instance,revision]);
  return <BsFormContext.Provider key={recordKey} value={context}>{children}</BsFormContext.Provider>;
}
