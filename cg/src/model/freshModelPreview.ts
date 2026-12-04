import type { ModelPreviewChange } from '../models/generation/FreshModelPreview';
import { diffSource, type DiffLine } from './generationDiff';

export interface PreviewNode { name: string; path: string; children: PreviewNode[]; file?: ModelPreviewChange }
export function buildPreviewTree(files: readonly ModelPreviewChange[]): PreviewNode[] {
  const roots: PreviewNode[] = [];
  for (const file of [...files].sort((a, b) => a.relativePath.localeCompare(b.relativePath))) {
    let children = roots;
    const parts = file.relativePath.split('/');
    let path = '';
    parts.forEach((name, i) => {
      path += (i ? '/' : '') + name;
      let node = children.find(n => n.name === name);
      if (!node) { node = { name, path, children: [] }; children.push(node); }
      if (i === parts.length - 1) node.file = file;
      children = node.children;
    });
  }
  return roots;
}

export interface SplitLine { left?: DiffLine; right?: DiffLine }
export function splitPreviewDiff(original: string | null, generated: string): SplitLine[] | null {
  if (original === null) return generated.replace(/\r\n/g, '\n').split('\n').map((text, i) => ({ right: { kind: 'added', text, newLine: i + 1 } }));
  const diff = diffSource(original, generated);
  if (!diff) return null;
  const result: SplitLine[] = [];
  let removed: DiffLine[] = [], added: DiffLine[] = [];
  const flush = () => {
    for (let i = 0; i < Math.max(removed.length, added.length); i++) result.push({ left: removed[i], right: added[i] });
    removed = []; added = [];
  };
  for (const line of diff) {
    if (line.kind === 'same') { flush(); result.push({ left: line, right: line }); }
    else if (line.kind === 'removed') removed.push(line);
    else added.push(line);
  }
  flush();
  return result;
}
