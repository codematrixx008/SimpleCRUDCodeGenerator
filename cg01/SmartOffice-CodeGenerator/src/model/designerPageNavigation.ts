import type { Doc } from '../types/model';
import type { ActivePath } from '../types/ui';
import { hasPendingDesignerChanges } from './designerPendingState';

export interface SavedPageLocation {
  path: ActivePath;
  pageId: number | null;
  tabLayoutId: number | null;
  childLayoutId: number | null;
}

const emptyPath: ActivePath = { pageId: null, tabId: null, childId: null };
const key = (workspaceId: string) => `smartoffice-designer-location-v1:${workspaceId}`;

export function readPageLocation(workspaceId: string): SavedPageLocation | null {
  try {
    const value = JSON.parse(localStorage.getItem(key(workspaceId)) ?? 'null');
    const isId = (id: unknown) => id === null || (typeof id === 'number' && Number.isSafeInteger(id) && id > 0);
    return value && value.path && ['pageId', 'tabId', 'childId'].every((field) =>
      value.path[field] === null || typeof value.path[field] === 'string') &&
      [value.pageId, value.tabLayoutId, value.childLayoutId].every(isId) ? value : null;
  } catch { return null; }
}

export function rememberPageLocation(workspaceId: string, location: SavedPageLocation): void {
  try { localStorage.setItem(key(workspaceId), JSON.stringify(location)); } catch { /* Optional UI preference. */ }
}

export function describeLocation(doc: Doc, path: ActivePath): SavedPageLocation {
  const ids = doc.persistence?.identities;
  const identity = (id: string | null) => id ? ids?.[id] : undefined;
  return { path, pageId: identity(path.pageId)?.entityId ?? null,
    tabLayoutId: identity(path.tabId)?.layoutId ?? null,
    childLayoutId: identity(path.childId)?.layoutId ?? null };
}

export function resolvePageLocation(doc: Doc, location: SavedPageLocation | null): ActivePath {
  const ids = doc.persistence?.identities;
  const page = doc.pages.find((node) => node.id === location?.path.pageId ||
    (location?.pageId != null && ids?.[node.id]?.entityId === location.pageId)) ?? doc.pages[0];
  if (!page) return { ...emptyPath };
  const ordered = <T extends { index: number; visible: boolean }>(nodes: T[]) =>
    [...nodes].filter((node) => node.visible).sort((a, b) => a.index - b.index);
  const tabs = ordered(page.tabs);
  const tab = tabs.find((node) => node.id === location?.path.tabId ||
    (location?.tabLayoutId != null && ids?.[node.id]?.layoutId === location.tabLayoutId)) ?? tabs[0];
  const children = ordered(tab?.children ?? []);
  const child = children.find((node) => node.id === location?.path.childId ||
    (location?.childLayoutId != null && ids?.[node.id]?.layoutId === location.childLayoutId)) ?? children[0];
  return { pageId: page.id, tabId: tab?.id ?? null, childId: child?.id ?? null };
}

/** A saved local draft can be clean relative to localStorage but still differ from SQL. */
export function canReloadSavedPage(doc: Doc, dirty: boolean, uncertain: boolean): boolean {
  return !dirty && !uncertain && !hasPendingDesignerChanges(doc);
}
