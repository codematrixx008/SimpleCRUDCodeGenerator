import type { GeneratedFileNode, GenerationRunInfo } from '../models/generation/GeneratedOutput';
import type { GenerationResult } from '../models/generation/GenerationResult';
export function toRun(result: GenerationResult): GenerationRunInfo {
  const runId = result.outputDirectory.match(/^GeneratedOutput\/([A-Za-z][A-Za-z0-9]*-\d{8}-\d{6}-[a-f0-9]{32})$/)?.[1];
  if (!runId) throw new Error('The server returned an invalid generation run.');
  return {...result, runId};
}
export function filePaths(nodes: GeneratedFileNode[]): string[] {
  return nodes.flatMap(node => node.isDirectory ? filePaths(node.children) : [node.relativePath]);
}
export function initialFile(nodes: GeneratedFileNode[]): string {
  const paths = filePaths(nodes);
  return paths.find(p => p.endsWith('.tsx')) ?? paths.find(p => p !== 'generation-manifest.json') ?? paths[0] ?? '';
}
export interface SourceTabs { paths: string[]; active: string }
export function openSource(state: SourceTabs, path: string): SourceTabs {
  if (!path) return state;
  return {paths: state.paths.includes(path) ? state.paths : [...state.paths, path], active: path};
}
export function closeSource(state: SourceTabs, path: string): SourceTabs {
  const index = state.paths.indexOf(path);
  if (index < 0) return state;
  const paths = state.paths.filter(p => p !== path);
  return {paths, active: state.active === path ? paths[Math.min(index, paths.length - 1)] ?? '' : state.active};
}
export function reconcileTabs(state: SourceTabs, nodes: GeneratedFileNode[]): SourceTabs {
  const allowed = new Set(filePaths(nodes));
  const paths = state.paths.filter(path => allowed.has(path));
  if (paths.length) return {paths, active: paths.includes(state.active) ? state.active : paths[0]};
  return openSource({paths: [], active: ''}, initialFile(nodes));
}
export function sourceLanguage(path: string): string { return path.endsWith('.cs') ? 'C#' : path.endsWith('.tsx') ? 'TSX' : path.endsWith('.ts') ? 'TS' : path.endsWith('.json') ? 'JSON' : path.endsWith('.sql') ? 'SQL' : 'Text'; }
export type TokenKind = 'comment' | 'string' | 'keyword' | 'number' | 'tag' | 'plain';
export interface SourceToken { text: string; kind: TokenKind }
const keywords = new Set('abstract as async await bool boolean break case catch class const continue decimal default delete do double else enum export extends false finally float for foreach from function get if implements import in int interface internal let long namespace new null number object of out override private protected public readonly record ref return sealed set static string switch this throw true try type typeof undefined using var virtual void while with yield select insert update into values where join on order by create alter table begin end declare exec procedure and or not is union group having count nvarchar bit datetime2 uniqueidentifier'.split(' '));
// Lightweight, line-oriented coloring of generated source, not a parser. React escapes all token text.
export function tokenizeLine(line: string, language: string): SourceToken[] {
  if (language === 'text' || line.length > 8000) return [{text: line, kind: 'plain'}];
  const pattern = /\/\/.*|\/\*.*?(?:\*\/|$)|--[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|<\/?[A-Za-z][\w.:-]*|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b/g;
  const tokens: SourceToken[] = []; let offset = 0;
  for (const match of line.matchAll(pattern)) {
    const text = match[0], at = match.index!;
    if (at > offset) tokens.push({text: line.slice(offset, at), kind: 'plain'});
    const kind: TokenKind = text.startsWith('//') || text.startsWith('/*') || (language === 'sql' && text.startsWith('--')) ? 'comment' :
      /^["'`]/.test(text) ? 'string' : /^\d/.test(text) ? 'number' : language === 'tsx' && text.startsWith('<') ? 'tag' :
      keywords.has(language === 'sql' ? text.toLowerCase() : text) ? 'keyword' : 'plain';
    tokens.push({text, kind}); offset = at + text.length;
  }
  if (offset < line.length) tokens.push({text: line.slice(offset), kind: 'plain'});
  return tokens;
}
export function findSourceLines(lines: string[], query: string): number[] {
  if (!query) return [];
  const needle = query.toLowerCase();
  return lines.flatMap((line, i) => line.toLowerCase().includes(needle) ? [i] : []);
}
