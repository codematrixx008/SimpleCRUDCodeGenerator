import { useBsMessages } from '../../localization/BsMessagesProvider';
import { useContext,useEffect,useLayoutEffect,useRef,useSyncExternalStore } from 'react';
import { BsFormContext } from '../../forms/BsFormContext';
import { bsValidateModel } from '../core/validationEngine';
import { useBsForm } from '../hooks/useBsForm';
import type { BsFieldDefinition,BsFieldResult,BsValidationKind } from '../core/validation.types';
const useLayout = typeof window === 'undefined' ? useEffect : useLayoutEffect;
const metadataKeys=['type','inputType','valueKind','required','min','max','minLength','maxLength','countMediaAsContent','pattern','precision','integer','multiple','minDate','maxDate','includeDates','excludeDates','filterDate','accept','maxSizeBytes','existingFile','validationRules','validationMessages','when','retainOnUnmount','sectionId'];
export function useBsValidatedControl(source:Record<string,any>,kind:BsValidationKind,id:string,boundValue:unknown,bound:boolean, authoredProps:Record<string,unknown> = source){
  const translate = useBsMessages();
  const context=useContext(BsFormContext),fieldName=source.fieldName??source.profileField?.name??id;
  const ref=useRef(source);ref.current=source;
  const value=useRef<unknown>(source.pendingFile??source.checked??source.value??source.defaultValue??source.initialValue??'');
  if(source.value!==undefined)value.current=source.value;
  if(source.checked!==undefined)value.current=kind==='radio'?source.checked?source.value:undefined:source.checked;
  if(kind==='file' && source.pendingFile!==undefined)value.current=source.pendingFile;
  if(bound)value.current=boundValue;
  const definition:BsFieldDefinition={fieldName,kind,label:typeof source.label==='string'?source.label:undefined,id};
  for(const key of metadataKeys)if(source[key]!==undefined)(definition as any)[key]=source[key];
  definition.source = 'control';
  definition.authoredValidationProps = metadataKeys.filter(key => authoredProps[key] !== undefined);
  const def=useRef(definition);def.current=definition;
  const standalone=useBsForm({values:{[fieldName]:value.current},getValues:()=>({[fieldName]:value.current}),
    fields:source.autoValidate?[definition]:[],validateOn:source.validateOn??'blur',collectAllErrors:source.collectAllErrors,
    onValidationChange:result=>ref.current.onValidationChange?.(result.fieldResults[fieldName]??{fieldName,isValid:true,issues:[],errors:[]} satisfies BsFieldResult)});
  const managed=context?.form && source.validationRegistration!=='presentation'?context.form:undefined;
  const form=managed??standalone,active=Boolean(managed||source.autoValidate)&&source.validationRegistration!=='presentation';
  useSyncExternalStore(form.subscribe,form.getSnapshot,form.getSnapshot);
  const token=useRef({});
  useLayout(()=>{
    if(!managed||!active)return;
    return managed.register(token.current,{
      definition:()=>def.current,
      element:()=>ref.current.__element?.()??(typeof document!=='undefined'?document.getElementById(def.current.id!):null),
      focus:()=>{if(ref.current.__focus)ref.current.__focus();else if(typeof document!=='undefined')document.getElementById(def.current.id!)?.focus();},
    });
  },[managed,fieldName,active,kind,bound]);
  const signature=JSON.stringify(definition,(_key,item)=>typeof item==='function'?item.toString():item instanceof RegExp?`${item.source}/${item.flags}`:item);
  useLayout(()=>{if(active)form.refresh();},[form,signature,active,source.value,source.checked]);
  const effective=managed?.definition(fieldName),rawError=active?form.errors[fieldName]:undefined;
  const reported=useRef('');
  const fieldResult=form.result.fieldResults[fieldName]??{fieldName,isValid:true,issues:[],errors:[]};
  const issue = fieldResult.issues.find(item => item.message === rawError);
  let error = rawError;
  if (issue && rawError) {
    const label = typeof source.label === 'string' ? source.label : issue.label ?? String(fieldName);
    const parameters = { ...issue.args, label };
    error = translate('field.' + fieldName + '.' + issue.rule, rawError, parameters, 'validation');
    if (error === rawError && issue.code !== issue.rule)
      error = translate(issue.code, rawError, parameters, 'validation');
    if (error === rawError && !issue.customMessage)
      error = translate(issue.rule, rawError, parameters, 'validation');
  }
  const resultSignature=JSON.stringify(fieldResult);
  useEffect(()=>{
    if(!managed||!active||!(form.changed||form.attempted||form.touched[fieldName])||reported.current===resultSignature)return;
    reported.current=resultSignature;ref.current.onValidationChange?.(fieldResult);
  },[managed,active,form,resultSignature,fieldName]);

  const observe=(next:unknown,raw?:unknown,hasRaw=false)=>{
    value.current=next;if(active)form.change(fieldName,raw,hasRaw);
  };
  return {active,definition:effective,error,invalid:Boolean(error),observe,
    blur:()=>{if(active)form.blur(fieldName);},
    validateCandidate:(candidate:unknown)=>{
      const definition=managed?.definition(fieldName)??def.current;
      const fields=[{...definition,validationRules:(definition as any).rules??definition.validationRules}];
      return bsValidateModel({...form.getValues(),[fieldName]:candidate},{fields}).errors[fieldName];
    },
    reject:(message:string)=>{if(active)form.setFieldIssue(fieldName,message);}};
}
