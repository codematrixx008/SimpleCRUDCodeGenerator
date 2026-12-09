import { responseFailure, apiFailureError } from '../api/apiFailure';
import { accountFetch } from '../../userContext/accountSession';
import type { GenericRecord } from '../appData.types';
import type { BsEnterpriseGridPageRequest, BsEnterpriseGridPageResult } from 'my-bs-controls/enterprise-grid';
import { bsAssertPage, bsAssertPagedResult } from 'my-bs-controls/grid-contracts';
import { buildAppGridQuery, compactAppGridQuery } from '../../pageFramework/grid/appGridQuery';
import { emptyFilters } from 'my-bs-controls/enterprise-grid/contracts';

/** Application transport for relation-scoped generic collections.
 * Unlike a client-only filter, EVERY page request includes root/parent IDs.
 * The production server must independently validate them against authorization/membership.
 */
export interface ScopedCollectionQuery {
  moduleId: number;
  /** Unscoped modules use /grid; root-linked modules always use /context-grid. */
  endpoint?: 'grid' | 'context-grid';
  contextIds: Readonly<Record<string, string>>;
  scopeKey: string;
  baseUrl: string;
  criteria?: Readonly<Record<string, string>>;
  /** Cache invalidation token; never sent to server as a business filter. */
  revision?: number;
}
export interface ScopedCollectionPage extends BsEnterpriseGridPageResult<GenericRecord> { totalCount: number; hasMore: boolean }
export async function requestScopedCollectionPage(
  query: ScopedCollectionQuery,
  page: number,
  pageSize: number,
  signal?: AbortSignal,
  grid?: Pick<BsEnterpriseGridPageRequest, 'sort' | 'filters' | 'search'>,
): Promise<ScopedCollectionPage> {
  bsAssertPage({ page, pageSize });
  const endpoint = `${query.baseUrl.replace(/\/$/, '')}/modules/${query.moduleId}/${query.endpoint ?? 'context-grid'}`;
  const apiQuery = buildAppGridQuery({scopeKey:query.scopeKey, page, pageSize,
    contextIds:query.contextIds, moduleText:query.criteria?.text,
    sort:grid?.sort??[],filters:grid?.filters??emptyFilters(),search:grid?.search??''});
  const response = await accountFetch(endpoint, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json', 'X-App-Scope': query.scopeKey },
    body: JSON.stringify(compactAppGridQuery(apiQuery)),
    signal,
  });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== 'object' || !('rows' in payload) ||
    !('totalCount' in payload) || !('hasMore' in payload))
    throw Error('Invalid collection grid page response.');
  return bsAssertPagedResult(payload as ScopedCollectionPage, page, pageSize);
}

/** Optional server features share EXACTLY the same immutable module/root context. */
export async function requestScopedCollectionOperation(
  query: ScopedCollectionQuery,
  operation: 'distinct' | 'export',
  request: Record<string, unknown>,
  signal: AbortSignal,
): Promise<unknown> {
  const leaf = query.endpoint === 'grid' ? operation : `context-${operation}`;
  const {sort,filters,search, ...operationArgs} = request as {sort?: BsEnterpriseGridPageRequest['sort'];filters?: BsEnterpriseGridPageRequest['filters'];search?:string};
  const grid = buildAppGridQuery({ scopeKey:query.scopeKey,page:0,pageSize:1,
    contextIds:query.contextIds,moduleText:query.criteria?.text,
    sort:sort??[], filters:filters??emptyFilters(),search:search??'' });
  const response = await accountFetch(`${query.baseUrl.replace(/\/$/, '')}/modules/${query.moduleId}/${leaf}`, {
    method: 'POST', credentials: 'include',
    headers: { 'Content-Type':'application/json', 'X-App-Scope':query.scopeKey },
    body: JSON.stringify({ ...compactAppGridQuery(grid), ...operationArgs }),
    signal,
  });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  return response.json() as Promise<unknown>;
}
