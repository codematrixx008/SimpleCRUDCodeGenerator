import type { AppNavigationState } from '../../../navigation/appNavigation';

/** Ephemeral, non-persistent one-shot navigation context. No rows or filter state. */
export interface NavbarSearchIntent { readonly key: string; readonly text: string; readonly tag: string }
let sequence = 0;
let armed: NavbarSearchIntent | null = null;
let mostRecent: NavbarSearchIntent | null = null;
const listeners = new Set<() => void>();
export function searchExecutionScope(context: {source?:string; baseUrl?:string; scopeKey?:string}, userId:string|number, sessionRevision = 0) {
  return JSON.stringify([context.source,context.baseUrl,context.scopeKey,userId,sessionRevision]);
}
export function searchIntentKey(nav: AppNavigationState, executionScope = '') {
  return JSON.stringify([nav.workspace, nav.parentId, nav.childId,
    Object.entries(nav.contextIds ?? {}).sort(([a],[b]) => a.localeCompare(b)), executionScope]);
}
export function subscribeSearchIntent(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}
/** The epoch remains after consumption to avoid a second List rows request. */
export function getSearchIntentEpoch(key: string, text: string) {
  return mostRecent?.key === key && mostRecent.text === text ? mostRecent.tag : '';
}
/** Called only by WTN's approved-commit callback. */
export function armSearchIntent(nav: AppNavigationState, text: string, executionScope = '') {
  armed = {key:searchIntentKey(nav, executionScope), text, tag:String(++sequence)};
  mostRecent = armed;
  listeners.forEach(listener => listener());
}
export function peekSearchIntent(key: string, text: string) {
  return armed?.key === key && armed.text === text ? armed : null;
}
export function consumeSearchIntent(tag: string) {
  if (armed?.tag !== tag) return false;
  armed = null;
  return true;
}
/** Clear only on departure, not during an approved List commit. */
export function cancelSearchIntentOnDeparture(nav: AppNavigationState, executionScope = '') {
  if (armed && (armed.key !== searchIntentKey(nav, executionScope) || armed.text !== nav.listSearchText)) armed = null;
}
