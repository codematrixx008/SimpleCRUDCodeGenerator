import type { WorkspaceModelPreview } from '../models/generation/FreshModelPreview';
import type { WorkspaceResolution } from '../models/generation/Workspace';
import { actionable, requiresExplicit } from './freshWorkspaceApproval';
export interface ReviewIssue { id: string; severity: 'blocking' | 'warning' | 'action'; title: string; message: string; path?: string; designs?: string[]; nextStep?: string }
const guidance: Record<string, { title: string; nextStep: string }> = {
  OUTPUT_MODEL: { title: 'Design could not be generated', nextStep: 'Correct the reported field or layout in Designer / metadata, save, then generate again.' },
  OUTPUT_SCOPE: { title: 'Design is not eligible', nextStep: 'Review the saved design and its required linked designs in Design scope.' },
  METADATA_REVIEW: { title: 'Generated metadata needs review', nextStep: 'Review the reported field settings before saving or exporting its group.' },
  WRITE_VALIDATION_REQUIRED: { title: 'Write validation contract required', nextStep: 'Review explicit reference, cascade, choice and storage policies. This is not an optional warning.' },
  CAPABILITY_ACCEPTANCE_D053: { title: 'JSON collection acceptance required', nextStep: 'Complete native generated CRUD roundtrips before enabling publication.' },
  CAPABILITY_ACCEPTANCE_D056: { title: 'Generic control acceptance required', nextStep: 'Verify generated controls, validation and writes against the runtime.' },
  CAPABILITY_ACCEPTANCE_D057: { title: 'Exact-number acceptance required', nextStep: 'Verify BIGINT/decimal precision and actual SQL roundtrips; do not use JavaScript numbers for exact storage.' },
  CAPABILITY_ACCEPTANCE_D059: { title: 'Temporal acceptance required', nextStep: 'Verify time/local datetime storage and wire roundtrips.' },
  CAPABILITY_ACCEPTANCE_D060: { title: 'Option binding acceptance required', nextStep: 'Verify actual option loading, cascade and saved value behavior.' },
  CAPABILITY_ACCEPTANCE_D061: { title: 'Reference policy acceptance required', nextStep: 'Verify effective create/patch values and SQL reference validation.' },
  CAPABILITY_ACCEPTANCE_D062: { title: 'Database foreign-key acceptance required', nextStep: 'Verify the reviewed FK and actual generated CRUD behavior.' },
  OUTPUT_DECLARED_SECTION: { title: 'Target dependencies require review', nextStep: 'Review the declared runtime dependencies in Details. This group remains preview-only until the target contract is verified.' },
  OUTPUT_OWNER_MISSING: { title: 'Required owner output is missing', nextStep: 'Include the owning module and regenerate its complete dependency group.' },
  OUTPUT_MODULE_INCOMPLETE: { title: 'Module output is incomplete', nextStep: 'Resolve the module diagnostics, then generate the complete module again.' },
  OUTPUT_FRAMEWORK: { title: 'Framework contract is incompatible', nextStep: 'Review the reported framework requirement in Details before regenerating.' },
};
/** One presentation of each cause; retained server diagnostics still authorize every operation. */
export function generationIssues(preview: WorkspaceModelPreview, selected: readonly string[], choices: Readonly<Record<string, WorkspaceResolution['choice']>>): ReviewIssue[] {
  const issues: ReviewIssue[] = [];
  const ids = new Set(selected);
  const diagnostics = preview.approval?.diagnostics ?? [];
  const registrations = preview.registrations ?? [];
  const paired = new Set<number>();
  const grouped = new Map<string, ReviewIssue>();
  const outputOnly = preview.mode === 'GenerationOnly';
  const designLabel = (id: number) => `${preview.outputPlan?.roots.find(r=>r.pageId===id)?.pageKey ?? preview.designs?.find(d=>d.pageId===id)?.pageKey ?? 'Design'} (${id})`;
  const add = (code: string, message: string, severity: ReviewIssue['severity'], pages: number[] = [], path?: string) => {
    const key = JSON.stringify([code,message,path]);
    const old = grouped.get(key);
    const designs = [...new Set([...(old?.designs ?? []),...pages.map(designLabel)])];
    if (old) {
      old.designs = designs;
      if (severity==='blocking' || severity==='action' && old.severity==='warning') old.severity=severity;
    } else {
      const help = guidance[code];
      const issue: ReviewIssue = {id:`diagnostic-${grouped.size}`,severity,title:help?.title ?? code,message,path,designs,nextStep:help?.nextStep};
      grouped.set(key,issue); issues.push(issue);
    }
  };
  // Apply is intentionally unavailable in Generation Only; it is not a diagnostic.
  if (!outputOnly && !preview.canApply && !diagnostics.some(d=>d.severity==='error' && !d.groupId)) issues.push({id:'apply-disabled',severity:'blocking',title:'Apply unavailable',message:'The current preview or target is not authorized for Apply. Check readiness details and refresh after resolving the issue.'});
  for (const d of diagnostics) {
    if (d.severity !== 'error' && d.severity !== 'warning') continue;
    const r = d.code==='REGISTRATION_REVIEW' ? registrations.findIndex(r=>d.message===`${r.relativePath}: ${r.message}`) : -1;
    if(r>=0) paired.add(r);
    const page = /^Page (\d+)(?::| excluded\/blocked:)\s*(.*)$/s.exec(d.message);
    // Only remove the exact envelope added by ProjectChangeSelection, preserving the cause.
    const cause = page?.[2] ?? d.message;
    const pages = page ? [Number(page[1])] : preview.approval?.groups?.find(g=>g.groupId===d.groupId)?.pageIds ?? [];
    const selectedGroup = !d.groupId || !selected.length || preview.approval?.changes.some(c=>ids.has(c.changeId)&&c.groupId===d.groupId);
    add(d.code,r>=0?registrations[r].message:cause,d.severity==='error' && selectedGroup?'blocking':'warning',pages,r>=0?registrations[r].relativePath:undefined);
  }
  // Project issues also describe excluded roots with no files / selectable group.
  // Merge their cause with the corresponding approval diagnostic instead of rendering both.
  for (const p of preview.projectIssues ?? []) {
    const pairedDiagnostic = diagnostics.some(d=>d.code===p.code && (d.message===p.message || d.message===`Page ${p.pageId}: ${p.message}` || d.message===`Page ${p.pageId} excluded/blocked: ${p.message}`));
    if (pairedDiagnostic && p.code!=='OUTPUT_MODEL' && p.code!=='OUTPUT_SCOPE') continue;
    add(p.code,p.message,'blocking',p.pageId == null?[]:[p.pageId]);
  }
  for (const [i,r] of registrations.entries()) {
    // GOW's optional SQL and integration descriptors carry standard instructions,
    // already available in Details. Explicit server errors/conflicts still surface.
    if (outputOnly && !paired.has(i) && r.status==='Review' && (r.relativePath==='integration/registrations.json' || r.relativePath.startsWith('database/Review/GeneratedMetadata/'))) continue;
    if (!paired.has(i) && ['Blocked','Conflict','Review'].includes(r.status)) issues.push({id:`registration-${i}`,severity:r.status==='Review'?'action':'warning',title:`Registration: ${r.status}`,message:r.message,path:r.relativePath});
  }
  for (const c of preview.approval?.changes ?? []) {
    if (!actionable(c.status)) continue;
    const choice=choices[c.changeId];
    if (requiresExplicit(c.status) && !(choice==='AcceptGenerated'||(c.status==='Merge'&&choice==='UseMerged'))) issues.push({id:`review-${c.changeId}`,severity:'action',title:'File review required',message:`${c.status}: review the differences and choose a resolution.`,path:c.relativePath});
    if (ids.has(c.changeId) && (c.requiredChangeIds??[]).some(id=>!ids.has(id))) issues.push({id:`deps-${c.changeId}`,severity:'action',title:'Incomplete selection',message:`Include the required related changes before ${outputOnly?'saving or exporting':'Apply'}.`,path:c.relativePath});
  }
  // Group repeated field-level diagnostics only for known causes. Raw approval
  // diagnostics remain unchanged; grouping must not change readiness or severity.
  const compact = new Map<string, ReviewIssue>();
  const result: ReviewIssue[] = [];
  for (const issue of issues) {
    const acceptance = issue.title.endsWith('acceptance required');
    const write = issue.title === 'Write validation contract required';
    const hierarchy = issue.message.includes('Explicit Parent Tab required; no flat layout fallback.');
    if ((!acceptance && !write && !hierarchy) || issue.path) { result.push(issue); continue; }
    const key = JSON.stringify([issue.severity,hierarchy?'legacy-parent-tab':issue.title, hierarchy?[]:issue.designs ?? []]);
    const prior = compact.get(key);
    if (prior) {
      prior.message += '\n' + issue.message;
      prior.designs = [...new Set([...(prior.designs ?? []),...(issue.designs ?? [])])];
    } else {
      const item = {...issue, title:hierarchy?'Legacy hierarchy requires explicit Designer layout':issue.title};
      compact.set(key,item); result.push(item);
    }
  }
  return result.sort((a,b)=>({blocking:0,action:1,warning:2}[a.severity]-{blocking:0,action:1,warning:2}[b.severity]));
}
