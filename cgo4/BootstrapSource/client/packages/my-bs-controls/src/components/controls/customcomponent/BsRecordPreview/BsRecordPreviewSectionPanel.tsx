import {useId,type ReactNode} from 'react';
export function BsRecordPreviewSectionPanel({title,expanded,onToggle,loading,error,onRetry,children}:{title:string;expanded:boolean;onToggle:()=>void;loading?:boolean;error?:string;onRetry?:()=>void;children?:ReactNode}){
 const id=useId();return <div className="bs-preview-section-panel"><button type="button" className="bs-preview-section-toggle" aria-expanded={expanded} aria-controls={id} onClick={onToggle}>{title}</button>
 {expanded&&<div id={id}>{loading&&<p role="status">Loading section…</p>}{error&&<div role="alert"><p>{error}</p>{onRetry&&<button type="button" onClick={onRetry}>Retry section</button>}</div>}{children}</div>}</div>;
}
