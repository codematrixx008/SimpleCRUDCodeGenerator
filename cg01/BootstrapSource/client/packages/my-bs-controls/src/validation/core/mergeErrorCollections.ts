import type { BsIssue, BsValidationResult } from './validation.types';
export function bsIssue(field: string | undefined, rule: string, message: string, extras: Partial<BsIssue>={}): BsIssue {
  const origin=extras.origin??'client',code=extras.code??rule;
  return {field,rule,code,message,origin,severity:'error',...extras,
    id:extras.id??`${field??'$form'}:${origin}:${code}`};
}
export function bsResult(issues: readonly BsIssue[]): BsValidationResult {
  const seen=new Set<string>(),errorList:BsIssue[]=[];
  for (const issue of issues) {
    const key=issue.id+':'+issue.message;
    if (!seen.has(key)) {seen.add(key);errorList.push(issue);}
  }
  const errors:Record<string,string>={},fieldResults:BsValidationResult['fieldResults']={};
  for (const issue of errorList) {
    if (issue.field) {
      const result=fieldResults[issue.field]??={fieldName:issue.field,isValid:true,issues:[],errors:[]};
      result.issues.push(issue);
      if (issue.severity==='error') {
        result.isValid=false;result.errors.push(issue.message);
        if (!errors[issue.field] || issue.origin==='server') errors[issue.field]=issue.message;
      }
    }
  }
  const errorCount=errorList.filter(i=>i.severity==='error').length;
  return {isValid:errorCount===0,errors,errorList,fieldResults,errorCount,warningCount:errorList.length-errorCount};
}
export function mergeErrorCollections(...groups: readonly (readonly BsIssue[])[]): BsValidationResult {
  return bsResult(groups.flat());
}
export function bsIssuesFromErrors(errors: Record<string,string> | readonly BsIssue[] | undefined, origin: BsIssue['origin']='client'): BsIssue[] {
  if (!errors) return [];
  return Array.isArray(errors)?errors.map(issue=>({...issue,origin:issue.origin??origin})):
    Object.entries(errors).filter(([,message])=>Boolean(message)).map(([field,message])=>bsIssue(field||undefined,origin,String(message),{origin}));
}
