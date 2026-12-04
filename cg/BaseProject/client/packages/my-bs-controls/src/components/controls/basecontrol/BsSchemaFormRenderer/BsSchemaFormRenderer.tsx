import clsx from 'clsx';
import { BsRichTextEditor } from '../BsRichTextEditor';
import { BsCheckboxControl } from '../BsCheckboxControl/BsCheckboxControl';
import BsDateInputControl from '../BsDateInputControl/BsDateInputControl';
import BsInputControl from '../BsInputControl/BsInputControl';
import BsSelectControl,{type SelectOption} from '../BsSelectControl/BsSelectControl';
import { mergeFieldDefinitions } from '../../../../validation/core/mergeFieldDefinitions';
import type { BsFieldDefinition } from '../../../../validation/core/validation.types';
export type BsFieldType='text'|'richtext'|'number'|'email'|'date'|'select'|'checkbox';
export type BsFormFieldSchema=Omit<BsFieldDefinition,'type'> & {
  type?:BsFieldType;label?:string;placeholder?:string;colClassName?:string;
  layout?:'vertical'|'horizontal';floatingLabel?:boolean;options?:SelectOption[];
  getOptions?:()=>SelectOption[];disabled?:boolean;controlProps?:Record<string,any>;
};
export type BsSchemaFormRendererProps<T extends Record<string,any>>={
  idPrefix?:string;values?:T;touched?:Partial<Record<keyof T,boolean>>;
  errors?:Partial<Record<keyof T,string|undefined>>;initialSnapshot?:Partial<T>;
  readOnly?:boolean;fields:readonly BsFormFieldSchema[];
  onChange?:(name:keyof T,value:any)=>void;onDirty?:(name:keyof T,dirty:boolean)=>void;rowClassName?:string;
};
export function BsSchemaFormRenderer<T extends Record<string,any>>({
  idPrefix,values,touched,errors,initialSnapshot,readOnly,fields,onChange,onDirty,rowClassName='row g-3',
}:BsSchemaFormRendererProps<T>){
  return <div className={clsx(rowClassName)}>{fields.map(f=>{
    const fieldName=f.fieldName??f.field??f.name??'';
    const combined=mergeFieldDefinitions(f,{...f.controlProps,fieldName,__source:'control'} as BsFieldDefinition)[0];
    const val=values?.[fieldName],err=touched?.[fieldName]?errors?.[fieldName]:undefined;
    const common:any={...f.controlProps,id:idPrefix?`${idPrefix}_${fieldName}`:fieldName,fieldName,
      label:f.label??fieldName,required:combined.required,min:combined.min,max:combined.max,minLength:combined.minLength,maxLength:combined.maxLength,
      validationRules:[...combined.rules,...combined.configuration.map(reason=>({rule:'__configuration',args:{reason}}))],
      disabled:readOnly||f.disabled,fullWidth:true,layout:f.layout,floatingLabel:f.floatingLabel,
      errorText:err,initialValue:initialSnapshot?.[fieldName],onDirtyChange:(dirty:boolean)=>onDirty?.(fieldName,dirty)};
    const controlled=values!==undefined?{value:val,onChange:(e:any)=>onChange?.(fieldName,e.target.value)}:{};
    let control;
    if(f.type==='richtext'){
      const richControlled=values!==undefined?{
        value:val??null,
        binding:'manual',
        onValueChange:(next:unknown,detail:unknown)=>{
          onChange?.(fieldName,next);
          f.controlProps?.onValueChange?.(next,detail);
          onDirty?.(fieldName,!Object.is(initialSnapshot?.[fieldName],next));
        },
      }:{};
      control=<BsRichTextEditor {...common} {...richControlled} disabled={f.disabled??f.controlProps?.disabled}
        readOnly={readOnly||f.controlProps?.readOnly} placeholder={f.placeholder??f.controlProps?.placeholder}/>;
    }
    else if(f.type==='select')control=<BsSelectControl {...common} {...controlled} options={f.options??f.getOptions?.()??[]} />;
    else if(f.type==='checkbox')control=<BsCheckboxControl {...common} {...(values!==undefined?{checked:!!val,onValueChange:(checked:boolean)=>onChange?.(fieldName,checked)}:{})}>{f.placeholder??f.label??fieldName}</BsCheckboxControl>;
    else if(f.type==='date')control=<BsDateInputControl {...common} {...(values!==undefined?{value:val,onValueChange:(_date:Date|null,iso:string)=>onChange?.(fieldName,iso)}:{})}/>;
    else control=<BsInputControl {...common} {...controlled} type={f.type??'text'} placeholder={f.placeholder}/>;
    return <div key={fieldName} className={f.colClassName??'col-12 col-md-6 col-xl-4'}>{control}</div>;
  })}</div>;
}
export default BsSchemaFormRenderer;
