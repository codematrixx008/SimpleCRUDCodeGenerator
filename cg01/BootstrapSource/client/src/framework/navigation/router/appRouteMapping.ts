import { defaultNavigation } from '../navigationDefaults';
import {
  buildBsUrl,
  parseBsUrl,
  type BsUrlLocation,
  type BsUrlParseResult,
} from 'my-bs-controls/navigation/routing';
import { appRouteRegistry } from './appRouteRegistry';
import { type AppNavigationState } from '../appNavigation';
import { workspaceByKey, workspaceDefaultParent } from '../../registry/workspaceRegistry';
import { resolveAppTab } from '../../registry/moduleRegistry';
import { TOP_SEARCH_PARAM, TOP_SEARCH_TEXT_LIMIT } from '../../search/topSearch.types';

import { PHONE_IDS } from '../../../modules/phoneNumbers/ids';
import { ADDRESS_IDS } from '../../../modules/addresses/ids';
import { APP_CHOICE_IDS } from '../../../modules/appChoices/ids';
import { APP_CHOICE_GROUP_IDS } from '../../../modules/appChoicesGroups/ids';

const previousTabBlocks: Readonly<Record<string, { previous: number; current: number }>> = {
  'phone-numbers': { previous: 1300, current: PHONE_IDS.phone },
  addresses: { previous: 1400, current: ADDRESS_IDS.address },
  'app-choices': { previous: 1600, current: APP_CHOICE_IDS.parent },
  'app-choice-groups': { previous: 1700, current: APP_CHOICE_GROUP_IDS.parent },
};

// The old IDs overlapped other modules' new IDs. Resolve legacy URLs within their workspace.
function remapLegacyTabPath(pathname: string): string {
  const match = /^\/app\/([^/]+)\/t\/(\d+)(?:\/(\d+))?(?=\/|$)/.exec(pathname);
  if (!match) return pathname;
  const [prefix, workspace, parent, child] = match;
  const block = previousTabBlocks[workspace];
  if (!block || parent !== String(block.previous)) return pathname;
  const offset = child === undefined ? undefined : Number(child) - block.previous;
  if (offset !== undefined && offset !== 1 && offset !== 2) return pathname;
  const childPath = offset === undefined ? '' : `/${block.current + offset}`;
  return `/app/${workspace}/t/${block.current}${childPath}${pathname.slice(prefix.length)}`;
}

export type AppUrlLocation = BsUrlLocation & { listSearchText?: string };
type AppUrlParseResult = Exclude<BsUrlParseResult, { ok: true }> | {
  ok: true;
  location: AppUrlLocation;
  canonicalUrl: string;
};

function acceptsSearch(location: BsUrlLocation) {
  if (location.kind !== 'tab') return false;
  const leaf = resolveAppTab(location.parentId, location.childId)?.leaf;
  return leaf?.kind === 'list' && !leaf.requiresRecord && Boolean(leaf.topSearch);
}

/** Converts legacy command targets to the URL's active-record/upstream distinction. */
export function appLocationForNavigation(target: AppNavigationState): AppUrlLocation {
  const selectedForRecord = resolveAppTab(target.parentId, target.childId);
  const contextIds = { ...target.contextIds };
  // Only old non-record command targets need the product's implicit ancestor adapter.
  if (
    target.contextIds === undefined &&
    target.recordId !== null &&
    !selectedForRecord?.leaf.requiresRecord && !selectedForRecord?.leaf.allowsCreate
  )
    contextIds[defaultNavigation.recordContextKey] = target.recordId;
  if (workspaceDefaultParent(target.workspace) === undefined)
    return { kind: 'workspace', workspace: target.workspace, contextIds };
  const selected = resolveAppTab(target.parentId, target.childId);
  if (!selected) throw Error('Requested tab is no longer available.');
  const recordId = selected.leaf.requiresRecord || selected.leaf.allowsCreate ? target.recordId : null;
  if (selected.parent.contextKey && recordId !== null)
    delete contextIds[selected.parent.contextKey];
  return {
    kind: 'tab',
    workspace: target.workspace,
    parentId: target.parentId,
    childId: target.childId,
    recordId,
    contextIds,
    ...(target.listSearchText ? { listSearchText: target.listSearchText } : {}),
  };
}

export function buildAppLocationUrl(location: AppUrlLocation): string {
  const registry = appRouteRegistry();
  const base = buildBsUrl(location, registry);
  const text = location.listSearchText?.trim();
  if (!text) return base;
  if (!acceptsSearch(location)) throw Error('Search text requires a searchable List.');
  if (text.length > TOP_SEARCH_TEXT_LIMIT) throw Error('Search text is too long.');
  const search = new URLSearchParams({ [TOP_SEARCH_PARAM]: text });
  const url = base + (base.includes('?') ? '&' : '?') + search.toString();
  if (url.length > (registry.maxUrlLength ?? 4096)) throw Error('The search URL is too long.');
  return url;
}

export function buildAppUrl(target: AppNavigationState): string {
  return buildAppLocationUrl(appLocationForNavigation(target));
}
export function readAppUrl(
  pathname: string,
  search: string,
  rootDefault: AppNavigationState,
): AppUrlParseResult {
  const registry = appRouteRegistry();
  if ((pathname === '/' || pathname === '/app' || pathname === '/app/') && !search) {
    const location = appLocationForNavigation(rootDefault);
    return { ok: true, location, canonicalUrl: buildAppLocationUrl(location) };
  }
  const routePath = remapLegacyTabPath(pathname);
  const params = new URLSearchParams(search);
  const terms = params.getAll(TOP_SEARCH_PARAM);
  if (!terms.length) return parseBsUrl(routePath, search, registry);
  if (pathname.length + search.length > (registry.maxUrlLength ?? 4096)) {
    return { ok: false, error: { status: 400, code: 'url-limit', message: 'The URL is too long.' } };
  }
  try {
    decodeURIComponent(search.replaceAll('+', ' '));
  } catch {
    return { ok: false, error: { status: 400, code: 'invalid-encoding', message: 'Malformed URL encoding.' } };
  }
  params.delete(TOP_SEARCH_PARAM);
  const parsed = parseBsUrl(routePath, params.size ? '?' + params.toString() : '', registry);
  if (!parsed.ok) return parsed;
  const text = terms[0].trim();
  if (terms.length !== 1 || text.length > TOP_SEARCH_TEXT_LIMIT || !acceptsSearch(parsed.location)) {
    return { ok: false, error: { status: 400, code: 'invalid-list-search', message: 'Search text requires an eligible List and a single valid term.' } };
  }
  const location = text ? { ...parsed.location, listSearchText: text } : parsed.location;
  return { ok: true, location, canonicalUrl: buildAppLocationUrl(location) };
}
/** Invalid deep links recover to their own workspace root, including under an IIS basename. */
export function recoveryWorkspace(pathname: string) {
  const key = pathname.match(/\/app\/([^/]+)/)?.[1];
  return key ? workspaceByKey(key) : undefined;
}
export function navigationForAppLocation(
  location: AppUrlLocation,
  previous: AppNavigationState,
): AppNavigationState {
  return {
    workspace: location.workspace,
    parentId: location.kind === 'tab' ? location.parentId : previous.parentId,
    childId: location.kind === 'tab' ? location.childId : previous.childId,
    recordId: location.kind === 'tab' ? location.recordId : null,
    contextIds: { ...location.contextIds },
    ...(location.listSearchText ? { listSearchText: location.listSearchText } : {}),
  };
}
