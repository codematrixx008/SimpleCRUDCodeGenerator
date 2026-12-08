import { useMemo, useState } from 'react';
import { buildPreviewTree, type PreviewNode, type ReviewFile } from '../../model/freshModelPreview';
import TreeView, { type TreeItem } from '../ui/TreeView';
import './fileReview.css';
import { Icon } from '../ui/icons';

export interface FileExplorerApproval { checked: ReadonlySet<string>; disabled: boolean; onToggle: (path: string, checked: boolean) => void }
const mark: Record<string, string> = { Create: '+', Update: 'M', New: '+', Modified: 'M', Unchanged: '✓', Untracked: '!', PreserveDeveloperChange: '✓', Merge: '⇄', Conflict: '!', DeletedExternally: '!', Retire: '−' };

export default function FileExplorer({ files, selected, onSelect, initiallyExpanded = false, approval, compact = false, showUnchanged, onShowUnchanged }: { files: readonly ReviewFile[]; selected: string; onSelect: (path: string) => void; initiallyExpanded?: boolean; approval?: FileExplorerApproval; compact?: boolean; showUnchanged?: boolean; onShowUnchanged?: (value:boolean)=>void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('');
  const [expansion, setExpansion] = useState({ open: initiallyExpanded, version: 0 });
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const statuses = useMemo(() => [...new Set(files.map(f => f.status))].sort(), [files]);
  const filtered = useMemo(() => files.filter(f => (!filter || f.status === filter) && f.relativePath.toLowerCase().includes(query.trim().toLowerCase())), [files, filter, query]);
  const tree = useMemo(() => buildPreviewTree(filtered), [filtered]);
  const toItem = (node: PreviewNode<ReviewFile>): TreeItem => node.file ? {
    id: node.path, label: node.name, title: `${node.path} — ${node.file.status}`, searchText: node.path,
    icon: node.name.endsWith('.json') ? 'fileJson' : node.name.endsWith('.sql') ? 'schema' : 'file', iconClassName: 'design',
    selected: selected === node.path, onSelect: () => onSelect(node.path),
    leading: approval && <span className="file-review-tree-check" onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}><input type="checkbox" aria-label={`Select ${node.path}`} checked={approval.checked.has(node.path)} disabled={approval.disabled} onChange={event => approval.onToggle(node.path, event.target.checked)}/></span>,
    trailing: <span className={`fresh-mark ${node.file.status.toLowerCase()}`} aria-label={node.file.status}>{mark[node.file.status] ?? node.file.status}</span>,
  } : {
    id: node.path, label: node.name, title: node.path, icon: 'folder', iconClassName: 'folder',
    expanded: expanded[node.path] ?? expansion.open,
    onToggle: () => setExpanded(previous => ({ ...previous, [node.path]: !(previous[node.path] ?? expansion.open) })),
    children: node.children.map(toItem),
  };
  const setAll = (open: boolean) => { setExpanded({}); setExpansion(value => ({ open, version: value.version + 1 })); };
  return <aside className={"fresh-tree"+(compact?" gux-tree":"")} aria-label="File explorer">{compact ? <div className="gux-tree-tools"><input aria-label="Search file paths" placeholder="Search files…" value={query} onChange={event=>setQuery(event.target.value)}/><details className="gux-menu"><summary title="Filter files" aria-label="Filter files"><Icon name="filter"/></summary><div className="gux-menu-content"><label>Status <select aria-label="Filter file status" value={filter} onChange={event=>setFilter(event.target.value)}><option value="">All statuses</option>{statuses.map(status=><option key={status}>{status}</option>)}</select></label>{onShowUnchanged&&<label><input type="checkbox" checked={showUnchanged} onChange={event=>{setFilter('');onShowUnchanged(event.target.checked)}}/> Show unchanged</label>}<small>{filtered.length} / {files.length} visible</small></div></details><button className="icon-btn" type="button" title="Expand all" aria-label="Expand all" onClick={()=>setAll(true)}><Icon name="plus"/></button><button className="icon-btn" type="button" title="Collapse all" aria-label="Collapse all" onClick={()=>setAll(false)}><Icon name="collapse"/></button></div> : <><h4>Files ({filtered.length}/{files.length})</h4><div className="file-review-tools"><input aria-label="Search file paths" placeholder="Search files…" value={query} onChange={event => setQuery(event.target.value)}/><select aria-label="Filter file status" value={filter} onChange={event => setFilter(event.target.value)}><option value="">All statuses</option>{statuses.map(status => <option key={status}>{status}</option>)}</select><button type="button" className="btn" onClick={() => setAll(true)}>Expand all</button><button type="button" className="btn" onClick={() => setAll(false)}>Collapse all</button></div></>}
    {tree.length ? <TreeView key={expansion.version} items={tree.map(toItem)} label="Review files" query={query.trim()} className="file-review-tree-view" /> : <p className="fresh-source-notice">No matching files.</p>}</aside>;
}
