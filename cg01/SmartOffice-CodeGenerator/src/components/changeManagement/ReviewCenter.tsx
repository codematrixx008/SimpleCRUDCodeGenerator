import type { ReactNode } from 'react';
import type { ReviewIssue } from '../../model/generationReview';
export type ReviewDetail = { label: string; count?: number; content: ReactNode };
/** Presentation only. Host owns classification, navigation and authorization. */
export function ReviewSummary({ files, selected, ready, issues }: { files: number; selected: number; ready: boolean; issues: readonly ReviewIssue[] }) {
  return <div className="gux-review-summary"><strong>Preview generated — preview itself does not write target files.</strong><span>{files} files · {selected} selected</span><span>{(['blocking','action','warning'] as const).map(s=>({s,n:issues.filter(i=>i.severity===s).length})).filter(x=>x.n>0).map(x=>`${x.n} ${x.s}`).join(' · ')||'No classified issues'}</span><span>{ready?'Ready to apply reviewed selection.':issues.some(i=>i.severity==='blocking')?'Apply blocked — see Issues.':'Review and select changes before Apply.'}</span></div>;
}
export function ReviewIssues({ issues, onNavigate, canNavigate }: { issues: readonly ReviewIssue[]; onNavigate: (path:string)=>void; canNavigate:(path:string)=>boolean }) {
  return <div className="gux-issues">{issues.length===0?<p>No classified issues. Unclassified notes remain in Details.</p>:issues.map(i=><div key={i.id} className="gux-issue"><strong className={`gux-severity-${i.severity}`}>{i.severity==='blocking'?'Blocking':i.severity==='warning'?'Warning':'Action'} · {i.title}</strong>{i.path&&<code>{i.path}</code>}<span>{i.message}</span>{i.path&&canNavigate(i.path)&&<button className="btn" type="button" onClick={()=>onNavigate(i.path!)}>Go to file</button>}</div>)}</div>;
}
export function ReviewDetails({ groups }: { groups: readonly ReviewDetail[] }) {
  return <div className="gux-details">{groups.map(g=><details key={g.label}><summary>{g.label}{g.count!==undefined?` (${g.count})`:''}</summary>{g.content}</details>)}</div>;
}
