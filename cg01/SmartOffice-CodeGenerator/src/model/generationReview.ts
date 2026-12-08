import type { WorkspaceModelPreview } from '../models/generation/FreshModelPreview';
import type { WorkspaceResolution } from '../models/generation/Workspace';
import { actionable, requiresExplicit } from './freshWorkspaceApproval';
export interface ReviewIssue { id: string; severity: 'blocking' | 'warning' | 'action'; title: string; message: string; path?: string }
/** Only structured statuses are interpreted; unclassified review notes remain available verbatim. */
export function generationIssues(preview: WorkspaceModelPreview, selected: readonly string[], choices: Readonly<Record<string, WorkspaceResolution['choice']>>): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const ids = new Set(selected);
  const diagnostics = preview.approval?.diagnostics ?? [];
  const registrations = preview.registrations ?? [];
  const paired = new Set<number>();
  if (!preview.canApply && !diagnostics.some(d=>d.severity==='error' && !d.groupId)) issues.push({id:'apply-disabled',severity:'blocking',title:'Apply unavailable',message:'The current preview or target is not authorized for Apply. Check readiness details and refresh after resolving the issue.'});
  for (const [i,d] of diagnostics.entries()) {
    if (d.severity !== 'error' && d.severity !== 'warning') continue;
    // FreshWorkspaceLifecycle emits REGISTRATION_REVIEW using exactly this path/message pair.
    const r = d.code==='REGISTRATION_REVIEW' ? registrations.findIndex(r=>d.message===`${r.relativePath}: ${r.message}`) : -1;
    if(r>=0) paired.add(r);
    issues.push({id:`diagnostic-${i}`,severity:d.severity==='error' && (!d.groupId || preview.approval?.changes.some(c=>ids.has(c.changeId)&&c.groupId===d.groupId))?'blocking':'warning',title:d.groupId?`${d.code} (group blocked)`:d.code,message:r>=0?registrations[r].message:d.message,path:r>=0?registrations[r].relativePath:undefined});
  }
  for (const [i,r] of registrations.entries()) {
    if (!paired.has(i) && ['Blocked','Conflict','Review'].includes(r.status)) issues.push({id:`registration-${i}`,severity:r.status==='Review'?'action':'warning',title:`Registration: ${r.status}`,message:r.message,path:r.relativePath});
  }
  for (const c of preview.approval?.changes ?? []) {
    if (!actionable(c.status)) continue;
    const choice=choices[c.changeId];
    if (requiresExplicit(c.status) && !(choice==='AcceptGenerated'||(c.status==='Merge'&&choice==='UseMerged'))) issues.push({id:`review-${c.changeId}`,severity:'action',title:'File review required',message:`${c.status}: review the differences and choose a resolution.`,path:c.relativePath});
    if (ids.has(c.changeId) && (c.requiredChangeIds??[]).some(id=>!ids.has(id))) issues.push({id:`deps-${c.changeId}`,severity:'action',title:'Incomplete selection',message:'Include the required related changes before Apply.',path:c.relativePath});
  }
  return issues.sort((a,b)=>({blocking:0,action:1,warning:2}[a.severity]-{blocking:0,action:1,warning:2}[b.severity]));
}
