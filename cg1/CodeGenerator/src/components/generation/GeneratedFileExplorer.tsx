import { useState } from 'react';
import TreeView, { type TreeItem } from '../ui/TreeView';
import { Icon } from '../ui/icons';
import type { GeneratedFileNode } from '../../models/generation/GeneratedOutput';
import { sourceLanguage } from '../../model/generatedSourceExplorer';

export default function GeneratedFileExplorer({ nodes, selected, onSelect, refresh, busy }: {
  nodes: GeneratedFileNode[]; selected: string; onSelect: (path: string) => void; refresh: () => void; busy: boolean;
}) {
  const [query, setQuery] = useState('');
  const [allOpen, setAllOpen] = useState<boolean | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const defaultOpen = (node: GeneratedFileNode) => allOpen ?? (!node.relativePath.includes('/') || selected.startsWith(node.relativePath + '/'));
  const toItem = (node: GeneratedFileNode): TreeItem => node.isDirectory ? {
    id: node.relativePath, label: node.name, title: node.name, searchText: node.relativePath, icon: 'folder', iconClassName: 'folder',
    expanded: expanded[node.relativePath] ?? defaultOpen(node),
    onToggle: () => setExpanded(old => ({...old, [node.relativePath]: !(old[node.relativePath] ?? defaultOpen(node))})),
    children: node.children.map(toItem),
  } : {
    id: node.relativePath, label: node.name, title: node.relativePath, searchText: node.relativePath,
    icon: node.name.endsWith('.json') ? 'fileJson' : node.name.endsWith('.sql') ? 'schema' : 'file',
    iconClassName: 'design output-icon-' + sourceLanguage(node.name).replace('#', 'sharp').toLowerCase(),
    selected: selected === node.relativePath, onSelect: () => onSelect(node.relativePath),
  };
  const setAll = (open: boolean) => {setAllOpen(open); setExpanded({});};
  return <aside className="output-explorer" aria-label="Generated file explorer">
    <div className="output-search"><input aria-label="Search file paths" placeholder="Search files…" value={query} onChange={e => setQuery(e.target.value)}/>
      <button className="icon-mini" type="button" disabled={busy} title="Refresh output" aria-label="Refresh output" onClick={refresh}><Icon name="refresh"/></button>
      <button className="icon-mini" type="button" title="Expand all" aria-label="Expand all" onClick={() => setAll(true)}><Icon name="plus"/></button>
      <button className="icon-mini" type="button" title="Collapse all" aria-label="Collapse all" onClick={() => setAll(false)}><Icon name="collapse"/></button>
    </div>
    <div className="tree-view-scroll">{nodes.length ? <TreeView items={nodes.map(toItem)} label="Generated files" query={query}/> : <p className="output-placeholder">{busy ? 'Loading files…' : 'No generated files to display.'}</p>}</div>
  </aside>;
}
