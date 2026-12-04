import { useMemo, useState } from 'react';
import { buildPreviewTree, type PreviewNode, type ReviewFile } from '../../model/freshModelPreview';
import './fileReview.css';
export interface FileExplorerApproval { checked: ReadonlySet<string>; disabled: boolean; onToggle: (path: string, checked: boolean) => void }
const mark: Record<string, string> = { Create: '+', Update: 'M', New: '+', Modified: 'M', Unchanged: '✓', Untracked: '!', PreserveDeveloperChange: '✓', Merge: '⇄', Conflict: '!', DeletedExternally: '!', Retire: '−' };
function TreeNode({ node, selected, onSelect, defaultOpen, search, approval }: { node: PreviewNode<ReviewFile>; selected: string; onSelect: (path: string) => void; defaultOpen: boolean; search: boolean; approval?: FileExplorerApproval }) {
  const [expanded, setExpanded] = useState(defaultOpen);
  const open = search || expanded;
  if (node.file) return <li><div className="file-review-tree-entry">{approval && <input type="checkbox" aria-label={`Select ${node.path}`} checked={approval.checked.has(node.path)} disabled={approval.disabled} onChange={e => approval.onToggle(node.path, e.target.checked)}/>}<button type="button" className={`fresh-tree-row fresh-tree-file ${selected === node.path ? 'selected' : ''}`} aria-pressed={selected === node.path} title={`${node.path} — ${node.file.status}`} onClick={() => onSelect(node.path)}>
    <span className="fresh-file-icon" aria-hidden="true">{node.name.endsWith('.sql') ? 'SQL' : node.name.endsWith('.cs') ? 'C#' : node.name.endsWith('.json') ? 'JSN' : node.name.endsWith('.tsx') || node.name.endsWith('.ts') ? 'TS' : 'FILE'}</span><span className="fresh-tree-name">{node.name}</span><span className={`fresh-mark ${node.file.status.toLowerCase()}`} aria-label={node.file.status}>{mark[node.file.status] ?? node.file.status}</span>
  </button></div></li>;
  return <li><button type="button" className="fresh-tree-row" aria-expanded={open} onClick={() => setExpanded(v => !v)} title={node.path}><span aria-hidden="true">{open ? '▾' : '▸'}</span><span className="fresh-folder" aria-hidden="true">▰</span><span className="fresh-tree-name">{node.name}</span></button>
    {open && <ul>{node.children.map(child => <TreeNode key={child.path} node={child} selected={selected} onSelect={onSelect} defaultOpen={defaultOpen} search={search} approval={approval}/>)}</ul>}</li>;
}
export default function FileExplorer({ files, selected, onSelect, initiallyExpanded = false, approval }: { files: readonly ReviewFile[]; selected: string; onSelect: (path: string) => void; initiallyExpanded?: boolean; approval?: FileExplorerApproval }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [expansion, setExpansion] = useState({ open: initiallyExpanded, version: 0 });
  const statuses = useMemo(() => [...new Set(files.map(f => f.status))].sort(), [files]);
  const filtered = useMemo(() => files.filter(f => (!filter || f.status === filter) && f.relativePath.toLowerCase().includes(query.trim().toLowerCase())), [files, filter, query]);
  const tree = useMemo(() => buildPreviewTree(filtered), [filtered]);
  return <aside className="fresh-tree" aria-label="File explorer"><h4>Files ({filtered.length}/{files.length})</h4><div className="file-review-tools"><input aria-label="Search file paths" placeholder="Search files…" value={query} onChange={e => setQuery(e.target.value)}/><select aria-label="Filter file status" value={filter} onChange={e => setFilter(e.target.value)}><option value="">All statuses</option>{statuses.map(s => <option key={s}>{s}</option>)}</select><button type="button" className="btn" onClick={() => setExpansion(v => ({open:true,version:v.version+1}))}>Expand all</button><button type="button" className="btn" onClick={() => setExpansion(v => ({open:false,version:v.version+1}))}>Collapse all</button></div>
    {tree.length ? <ul key={expansion.version}>{tree.map(node => <TreeNode key={node.path} node={node} selected={selected} onSelect={onSelect} defaultOpen={expansion.open} search={!!query.trim()} approval={approval}/>)}</ul> : <p className="fresh-source-notice">No matching files.</p>}</aside>;
}
