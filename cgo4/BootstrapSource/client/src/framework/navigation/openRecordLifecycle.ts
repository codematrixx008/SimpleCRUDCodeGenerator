import type { AppNavigationState } from './appNavigation';
import { parentById } from '../registry/moduleRegistry';
import { pageIdentityScope } from '../registry/pageResources';
import { moduleRequiredContexts } from '../registry/moduleTypes';

export const openRecordKey = (entry: AppNavigationState) => {
  const module = parentById(entry.parentId);
  const ancestors = module ? moduleRequiredContexts(module, entry.workspace)
    .filter(key => key !== module.contextKey).map(key => [key, entry.contextIds?.[key] ?? null]) : [];
  return JSON.stringify(ancestors.length ? [entry.workspace,entry.parentId,entry.recordId,ancestors] : [entry.workspace,entry.parentId,entry.recordId]);
};
export function openRecordScopes(entry: AppNavigationState): Set<string> {
  return new Set(parentById(entry.parentId)?.children.map(page => pageIdentityScope({...entry,childId:page.id})) ?? []);
}
export function detailLocation(entry: AppNavigationState): AppNavigationState | null {
  const detail=parentById(entry.parentId)?.children.find(page=>page.kind==='details'&&page.allowsCreate);
  return detail?{...entry,childId:detail.id}:null;
}
export function listLocation(entry: AppNavigationState): AppNavigationState | null {
  const list=parentById(entry.parentId)?.children.find(page=>page.kind==='list');
  return list?{...entry,childId:list.id,recordId:null}:null;
}
export function closeFallback(items: readonly AppNavigationState[], targets: ReadonlySet<string>, current: AppNavigationState): AppNavigationState | null {
  if(!targets.has(openRecordKey(current)))return null;
  const index=items.findIndex(entry=>openRecordKey(entry)===openRecordKey(current));
  const remaining=items.filter(entry=>!targets.has(openRecordKey(entry)));
  return remaining[Math.min(Math.max(index,0),remaining.length-1)]??listLocation(current);
}
export type CloseDecision='save'|'discard';
