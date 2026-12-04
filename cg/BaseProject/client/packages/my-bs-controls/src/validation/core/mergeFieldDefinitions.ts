import type { BsFieldDefinition, BsRule, BsValidationKind } from './validation.types';
import { deriveRulesFromProps } from './deriveRulesFromProps';
import { normalizeBsSchemaField } from './normalizeSchema';
import { bsDateOnly, bsFingerprint } from './normalizeValue';
export interface BsResolvedRule extends BsRule { messageRank: number; key: string }
export interface BsResolvedField extends BsFieldDefinition {
  fieldName: string; label: string; rules: BsResolvedRule[]; configuration: string[];
}
const knownTypes=new Set(['text','richtext','string','integer','decimal','search','password','email','url','tel','number','date','datetime-local','datetime','time','month','week','color','checkbox','radio','select','select2','combobox','dropdown','lookup','file','hidden','boolean']);
function semantic(field: BsFieldDefinition): BsValidationKind | undefined {
  if (field.kind==='boolean') return 'checkbox';
  if (field.kind && field.kind!=='text' && field.kind!=='string') return field.kind;
  const type=field.type??field.inputType;
  if (type==='number'||type==='integer'||type==='decimal') return 'number';
  if (type==='richtext') return 'richtext';
  if (type==='date') return 'date';
  if (type==='datetime-local' || type==='datetime') return 'datetime';
  if (type==='checkbox' || type==='boolean') return 'checkbox';
  if (type==='file') return 'file';
  if (type==='lookup') return 'lookup';
  if (type==='radio') return 'radio';
  if (['select','select2','combobox','dropdown'].includes(type??'')) return 'selection';
  if (type==='email' || type==='url') return 'text';
}
export function mergeFieldDefinitions(...definitions: readonly BsFieldDefinition[]): BsResolvedField[] {
  const groups=new Map<string,Array<BsFieldDefinition & {fieldName:string}>>();
  for (const input of definitions) {
    const field=normalizeBsSchemaField(input);
    groups.set(field.fieldName,[...groups.get(field.fieldName)??[],field]);
  }
  return [...groups].map(([fieldName,items])=>{
    const config:string[]=[],kinds=new Set(items.map(semantic).filter(Boolean));
    if (kinds.size>1 && !(kinds.size===2 && kinds.has('selection')&&kinds.has('lookup')))
      config.push(`incompatible semantic kinds: ${[...kinds].join(', ')}`);
    const authored = new Set(items.flatMap(field => field.authoredValidationProps ?? []));
    const overrideRuleNames = new Set(items.filter(field => field.source === 'control' &&
      field.authoredValidationProps?.includes('validationRules')).flatMap(field => field.validationRules?.map(rule => rule.rule) ?? []));
    const typeOverride = authored.has('type') || authored.has('inputType');
    const merged:any={fieldName,label:fieldName,configuration:config};
    const rules=new Map<string,BsResolvedRule>();
    for (const item of items) {
      let field = item;
      if (item.source !== 'control' && authored.size > 0) {
        field = { ...item };
        for (const key of authored) delete field[key as keyof BsFieldDefinition];
        if (typeOverride) { delete field.type; delete field.inputType; }
        field.validation = item.validation?.filter(rule => !overrideRuleNames.has(rule.rule));
        field.validationRules = item.validationRules?.filter(rule => !overrideRuleNames.has(rule.rule));
      }
      const {validation,validationRules,validationMessages,...props}=field;
      for (const [key,value] of Object.entries(props)) if (value!==undefined) merged[key]=value;
      const source=field.source==='control'?2:1;
      for (const r of deriveRulesFromProps(field)) {
        const explicit=r.message?.trim()?r.message:undefined;
        const custom=explicit??validationMessages?.[r.rule];
        const messageRank=explicit?(source===2?4:3):custom?source:0;
        const key=r.rule+':'+bsFingerprint(r.args??{})+(r.validate?':'+(r.id??bsFingerprint(r.validate)):'');
        const previous=rules.get(key);
        if (!previous || previous.messageRank<messageRank)
          rules.set(key,{...r,message:custom,messageRank,key});
      }
      const type=field.type??field.inputType;
      if (type && !knownTypes.has(type)) config.push(`unsupported type '${type}'`);
    }
    const all=[...rules.values()];
    for (const [lower,upper,argLower,argUpper] of [
      ['min','max','min','max'],['minLength','maxLength','min','max'],['minDate','maxDate','min','max']
    ]) {
      const lows=all.filter(r=>r.rule===lower),highs=all.filter(r=>r.rule===upper);
      const value=(r:BsResolvedRule,key:string)=>lower==='minDate'?bsDateOnly(r.args?.[key]):r.args?.[key];
      const lo=lows.reduce<BsResolvedRule|undefined>((a,b)=>!a||value(b,argLower)>value(a,argLower)?b:a,undefined);
      const hi=highs.reduce<BsResolvedRule|undefined>((a,b)=>!a||value(b,argUpper)<value(a,argUpper)?b:a,undefined);
      if (lo && hi && value(lo,argLower)>value(hi,argUpper)) config.push(`${lower} exceeds ${upper}`);
      for (const r of [...lows,...highs]) if (r!==lo && r!==hi) rules.delete(r.key);
    }
    merged.required=Boolean(merged.required||[...rules.values()].some(r=>r.rule==='required'||r.rule==='mustBeTrue'));
    merged.kind=[...kinds][0]??'text';
    merged.rules=[...rules.values()].sort((a,b)=>(a.rule==='required'||a.rule==='mustBeTrue'?-1:0)-(b.rule==='required'||b.rule==='mustBeTrue'?-1:0));
    // Derived DOM metadata always agrees with the active bounds.
    for (const r of merged.rules as BsResolvedRule[]) {
      if (r.rule==='minDate') merged.minDate=r.args?.min;
      if (r.rule==='maxDate') merged.maxDate=r.args?.max;
      if (r.rule==='min') merged.min=r.args?.min;
      if (r.rule==='max') merged.max=r.args?.max;
      if (r.rule==='minLength') merged.minLength=r.args?.min;
      if (r.rule==='maxLength') merged.maxLength=r.args?.max;
    }
    return merged as BsResolvedField;
  });
}
