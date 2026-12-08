import type { BsFieldDefinition, BsRule, BsRuleInput } from './validation.types';
export function normalizeBsRule(input: BsRuleInput): BsRule[] {
  if (input.enabled===false) return [];
  const {rule,message,id,enabled,severity,validate,dependsOn,args,...flat}=input;
  const base={rule,message,id,enabled,severity,validate,dependsOn,args:{...flat,...args}};
  if (rule==='integerRange' || rule==='range') {
    const a=base.args;
    if (rule==='range' && (a.min===undefined || a.max===undefined))
      return [{rule:'__configuration',args:{reason:'range requires min and max'}}];
    return [
      {...base,rule:rule==='integerRange'?'integer':'numeric',args:{}},
      ...(a.min===undefined?[]:[{...base,rule:'min',args:{min:a.min}}]),
      ...(a.max===undefined?[]:[{...base,rule:'max',args:{max:a.max}}]),
    ];
  }
  return [base];
}
export function deriveRulesFromProps(field: BsFieldDefinition): BsRule[] {
  const rules: BsRuleInput[]=[];
  const add=(rule:string,args?:Record<string,unknown>)=>rules.push({rule,args});
  const type=field.type??field.inputType;
  if (field.required && field.kind !== 'dateRange') add(field.kind==='checkbox'||field.kind==='boolean'||type==='checkbox'||type==='boolean'?'mustBeTrue':'required');
  if (field.kind==='number' || type==='number' || type==='integer' || type==='decimal') {
    add('numeric'); if (field.integer || type==='integer' || field.precision===0) add('integer');
  }
  if (type==='email' || type==='url') add(type);
  if (type==='boolean'||type==='checkbox') add('booleanType');
  if (field.kind==='date' || type==='date') add('validDate');
  if (field.kind==='dateRange') add('dateRange',{required: field.required === true});
  if (field.kind==='datetime' || (type==='datetime-local'||type==='datetime')) add('dateTime',{basis:field.valueKind === 'instant' ? 'instant' : 'local'});
  if (field.min!==undefined) add(field.kind==='datetime'||(type==='datetime-local'||type==='datetime')?'minDateTime':field.kind==='date'||type==='date'?'minDate':'min',{min:field.min, basis:field.valueKind === 'instant' ? 'instant' : undefined});
  if (field.max!==undefined) add(field.kind==='datetime'||(type==='datetime-local'||type==='datetime')?'maxDateTime':field.kind==='date'||type==='date'?'maxDate':'max',{max:field.max, basis:field.valueKind === 'instant' ? 'instant' : undefined});
  if (field.minLength!==undefined) add('minLength',{min:field.minLength});
  if (field.maxLength!==undefined) add('maxLength',{max:field.maxLength});
  if (field.pattern!==undefined) add('pattern',{pattern:field.pattern});
  if (field.minDate!==undefined) add('minDate',{min:field.minDate});
  if (field.maxDate!==undefined) add('maxDate',{max:field.maxDate});
  if (field.includeDates) add('includeDates',{dates:field.includeDates});
  if (field.excludeDates) add('excludeDates',{dates:field.excludeDates});
  if (field.filterDate) add('filterDate',{filter:field.filterDate});
  if (field.kind==='file'||type==='file') {
    if (field.accept!==undefined) add('fileType',{accept:field.accept});
    if (field.maxSizeBytes!==undefined) add('fileSize',{max:field.maxSizeBytes});
  }
  return [...rules,...field.validation??[],...field.validationRules??[]].flatMap(normalizeBsRule);
}
