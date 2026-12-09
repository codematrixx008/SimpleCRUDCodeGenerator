import { bsValidateModel } from '../core/validationEngine';
import { bsIsEmpty } from '../core/normalizeValue';
import { bsValidationRegistry } from '../core/validationRegistry';
import { mergeFieldDefinitions } from '../core/mergeFieldDefinitions';
import type { BsFieldDefinition, BsValidationMode, BsValidationOptions, BsValidationRegistry, BsValidationValues } from '../core/validation.types';
import type { BsCompatRuleBase, BsCompatRuleDescriptor, BsCompatRuleField, BsCompatRuleServices, BsCompatValidationHints, BsCompatValidationRegistry } from './BsCompatValidation.types';
export type BsCompatValidationErrors = Record<string,string>;
export interface BsCompatValidationContext<T extends BsValidationValues = BsValidationValues> { field:string;value:unknown;values:T }
export type BsCompatValidator<T extends BsValidationValues = BsValidationValues> = (context:BsCompatValidationContext<T>)=>string|undefined;
export type BsCompatValidationSchema<T extends BsValidationValues = BsValidationValues> = Readonly<Record<string,readonly BsCompatValidator<T>[]>>;
const compiled=new WeakMap<object,BsValidationOptions>();
const predicates=(schema:BsCompatValidationSchema):BsFieldDefinition[]=>Object.entries(schema).map(([field,checks])=>({
  fieldName:field,validation:checks.map((check,index)=>({rule:'custom',id:String(index),validate:c=>check(c)})),
}));
export function bsCompatValidateModel<T extends BsValidationValues>(values:T,schema:BsCompatValidationSchema<T>):BsCompatValidationErrors {
  return bsValidateModel(values,compiled.get(schema)??{fields:predicates(schema as BsCompatValidationSchema)}).errors;
}
export function bsCompatValidateField<T extends BsValidationValues>(field:string,values:T,rules:readonly BsCompatValidator<T>[]=[]):string|undefined {
  return bsCompatValidateModel(values,{[field]:rules})[field];
}
function predicate(label:string,validation:BsFieldDefinition['validation']):BsCompatValidator {
  return c=>bsValidateModel(c.values,{fields:[{fieldName:c.field,label,validation}]}).errors[c.field];
}
export const bsCompatRequired=(label:string):BsCompatValidator=>predicate(label,[{rule:'required'}]);
export const bsCompatMinLength=(label:string,min:number):BsCompatValidator=>predicate(label,[{rule:'minLength',args:{min}}]);
export const bsCompatMaxLength=(label:string,max:number):BsCompatValidator=>predicate(label,[{rule:'maxLength',args:{max}}]);
export const bsCompatIntegerRange=(label:string,min?:number,max?:number):BsCompatValidator=>predicate(label,[{rule:'integerRange',min,max}]);
export function bsCompatPatternMatches(pattern:RegExp,value:unknown):boolean {pattern.lastIndex=0;return pattern.test(String(value).trim());}
export const bsCompatPattern=(label:string,pattern:RegExp,message:string):BsCompatValidator=>predicate(label,[{rule:'pattern',args:{pattern},message:`${label} ${message}`}]);
export const bsCompatEqualToField=(label:string,field:string):BsCompatValidator=>predicate(label,[{rule:'equalToField',args:{field}}]);
export const bsCompatDateNotFuture=(label:string,toISO:(value:string)=>string,today:()=>Date=()=>new Date()):BsCompatValidator=>c=>
  bsValidateModel({...c.values,[c.field]:bsIsEmpty(c.value)?c.value:toISO(String(c.value))||String(c.value)},
    {fields:[{fieldName:c.field,label,validation:[{rule:'dateNotFuture'}]}],today}).errors[c.field];
export function bsCompatMergeValidationErrors(...groups:readonly BsCompatValidationErrors[]):BsCompatValidationErrors {return Object.assign({},...groups);}
const builtinNames=['required','mustBeTrue','numberType','booleanType','numeric','integerRange','range','minLength','maxLength','pattern','email','validDate','dateNotFuture','equalToField'];
export const bsCompatValidationRegistry = Object.freeze(Object.fromEntries(builtinNames.map(name=>[name,(descriptor:BsCompatRuleBase,label:string,services:BsCompatRuleServices)=>(
  c:BsCompatValidationContext)=>bsValidateModel(c.values,{fields:[{fieldName:c.field,label,validation:[descriptor]}],today:services.today}).errors[c.field]]))) as unknown as BsCompatValidationRegistry;
export function bsExtendCompatValidationRegistry<R extends BsCompatRuleBase,E extends BsCompatRuleBase>(base:BsCompatValidationRegistry<R>,extension:BsCompatValidationRegistry<E>):BsCompatValidationRegistry<R|E> {
  for (const key of Object.keys(extension)) if(Object.prototype.hasOwnProperty.call(base,key)) throw new Error(`Validation rule already registered: ${key}`);
  return Object.freeze({...base,...extension}) as unknown as BsCompatValidationRegistry<R|E>;
}
export function bsCompatCompileValidation(fields:readonly BsCompatRuleField[],registry?:BsCompatValidationRegistry,services?:BsCompatRuleServices):BsCompatValidationSchema;
export function bsCompatCompileValidation<R extends BsCompatRuleBase>(fields:readonly BsCompatRuleField<R>[],registry:BsCompatValidationRegistry<R>,services?:BsCompatRuleServices):BsCompatValidationSchema;
export function bsCompatCompileValidation(fields:readonly BsCompatRuleField<BsCompatRuleBase>[],registry:object=bsCompatValidationRegistry,services:BsCompatRuleServices={}):BsCompatValidationSchema {
  const seen=new Set<string>(),extension:Record<string,BsValidationRegistry[string]>={};
  for(const field of fields) {if(seen.has(field.field))throw new Error(`Duplicate validation field: ${field.field}`);seen.add(field.field);}
  for(const [key,factory] of Object.entries(registry)) if(!builtinNames.includes(key)) extension[key]={validate:c=>factory({rule:key,...c.args},c.label,{today:c.today})(c)};
  const options:BsValidationOptions={fields,registry:{...bsValidationRegistry,...extension},today:services.today};
  const schema=Object.fromEntries(fields.map(field=>[field.field,[(c:BsCompatValidationContext)=>bsValidateModel(c.values,{...options,fields:[field]}).errors[field.field]]]));
  compiled.set(schema,options);return schema;
}
export function bsCompatValidationHints(rules:readonly BsCompatRuleDescriptor[]=[]):BsCompatValidationHints {
  const merged=mergeFieldDefinitions({fieldName:'field',validation:rules})[0];
  const hints:BsCompatValidationHints={required:merged.rules.some(r=>r.rule==='required'||r.rule==='mustBeTrue')};
  for(const key of ['min','max','minLength','maxLength'] as const)
    if(merged[key]!==undefined)(hints as any)[key]=merged[key];
  return hints;
}
export function bsCompatPickValidation(schema:BsCompatValidationSchema,fields:readonly string[]):BsCompatValidationSchema {
  const selected=new Set(fields),next=Object.fromEntries(Object.entries(schema).filter(([field])=>selected.has(field)));
  const options=compiled.get(schema);if(options)compiled.set(next,{...options,fields:options.fields.filter(f=>selected.has(f.fieldName??f.field??f.name??''))});
  return next;
}
export function bsCompatValidateOperation(values:BsValidationValues,schema:BsCompatValidationSchema,mode:BsValidationMode):Record<string,string> {
  return bsValidateModel(values,{...compiled.get(schema)??{fields:predicates(schema)},mode}).errors;
}
