import type { BsIssue, BsValidationOptions, BsValidationResult, BsValidationValues } from './validation.types';
import { mergeFieldDefinitions } from './mergeFieldDefinitions';
import { bsIsEmpty, bsReadField } from './normalizeValue';
import { bsValidationRegistry } from './validationRegistry';
import { bsFormatValidationMessage } from './validation.messages';
import { bsIssue, bsIssuesFromErrors, bsResult } from './mergeErrorCollections';
import { richTextMetrics } from './richTextMetrics';
export function bsValidateModel(values: object, options: BsValidationOptions): BsValidationResult {
  const issues:BsIssue[]=[],registry=options.registry??bsValidationRegistry;
  let fields;
  try {fields=mergeFieldDefinitions(...options.fields);} catch(error) {
    return bsResult([bsIssue(undefined,'configuration',`Validation configuration error: ${String(error)}`,{origin:'configuration'})]);
  }
  for (const field of fields) {
    const name=field.fieldName,label=field.label??name;
    if (field.when) {
      try { const eligible=field.when(values); if (eligible && typeof (eligible as any).then==='function') { Promise.resolve(eligible).catch(()=>{}); throw new Error('Async applicability requires an explicit async adapter.'); } if (!eligible) continue; }
      catch(error) { issues.push(bsIssue(name,'configuration',`Validation configuration error for ${name}: ${String(error)}`,{origin:'configuration'})); continue; }
    }
    const has=Object.prototype.hasOwnProperty.call(values,name) || bsReadField(values,name)!==undefined;
    if (options.mode==='patch' && !has || options.mode==='search' && (!has||bsIsEmpty(bsReadField(values,name)))) continue;
    const config=[...field.configuration];
    for (const r of field.rules) {
      const validator=registry[r.rule];
      if (r.rule==='__configuration') config.push(r.args?.reason??'invalid rule');
      else if (!validator && !r.validate) config.push(`rule '${r.rule}' is not registered.`);
      else {
        try {const error=validator?.configure?.(r.args??{});if(error)config.push(`${r.rule}: ${error}`);}
        catch(error){config.push(String(error));}
      }
    }
    if (config.length) {
      issues.push(bsIssue(name,'configuration',`Validation configuration error for ${name}: ${config.join('; ')}`,{origin:'configuration'}));
      continue;
    }
    const stored=bsReadField(values,name);
    const raw=options.rawValues && Object.prototype.hasOwnProperty.call(options.rawValues,name)?options.rawValues[name]:stored;
    const value=field.kind==='file' && bsIsEmpty(raw) && field.existingFile?field.existingFile:raw;
    const richText=field.kind==='richtext'?richTextMetrics(value,field.countMediaAsContent):undefined;
    for (const r of field.rules) {
      const validator=registry[r.rule];
      if ((richText?.isEmpty??bsIsEmpty(value)) && !validator?.validateEmpty && !r.validate) continue;
      const context={field:name,label,richText,value:r.rule==='numberType'&&typeof value!=='number'?stored:value,values:values as BsValidationValues,args:r.args??{},today:options.today??(()=>new Date())};
      try {
        const error=(r.validate??validator.validate)(context);
        if (error && typeof (error as any).then==='function') { Promise.resolve(error).catch(()=>{}); throw new Error('Async validators require a future explicit async adapter.'); }
        if (error) {
          const custom=r.message && bsFormatValidationMessage(r.message,{...r.args,label});
          issues.push(bsIssue(name,r.rule,custom?.trim()?custom:error,{label,args:r.args,severity:r.severity??'error',code:r.key,...(custom?.trim()?{customMessage:true}:{})}));
          if (r.rule==='required' || r.rule==='mustBeTrue' || !options.collectAllErrors && r.severity!=='warning') break;
        }
      } catch(error) {
        issues.push(bsIssue(name,'configuration',`Validation configuration error for ${name}: ${String(error)}`,{origin:'configuration'}));break;
      }
    }
  }
  if (options.validateForm) {
    try { const extra=options.validateForm(values); if (extra && typeof (extra as any).then==='function') { Promise.resolve(extra).catch(()=>{}); throw new Error('Async form rules require an explicit async adapter.'); } issues.push(...bsIssuesFromErrors(extra).filter(issue=>!issues.some(existing=>existing.field===issue.field&&existing.message===issue.message)));}
    catch(error){issues.push(bsIssue(undefined,'configuration',`Validation configuration error: ${String(error)}`,{origin:'configuration'}));}
  }
  return bsResult(issues);
}
