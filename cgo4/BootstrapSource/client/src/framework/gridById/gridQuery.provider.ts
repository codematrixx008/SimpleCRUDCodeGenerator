import { employeeEnvironment } from '../../app/config/runtimeEnv';
import { accountFetch, getAccountUserId, getAccountSessionRevision, SESSION_EXPIRED_EVENT } from '../userContext/accountSession';
import { normalizeApiFailure, responseFailure, apiFailureError } from '../data/api/apiFailure';
import { readGridQueryResponse, readGridChooserMetadata } from './gridQuery.response';
import type { GridQueryRequest, GridQueryResponse, GridChooserMetadata } from '../../../packages/grid-query-core/src/index.mjs';
export const employeeGridApiBase = employeeEnvironment.employeeGridApiUrl;
async function post<T>(operation:string, request:{ GridId: number }, signal?:AbortSignal): Promise<T> {
  const base = employeeGridApiBase;
  const personal = request.GridId >= 1033 && request.GridId <= 1041;
  const user = personal ? getAccountUserId() : 0;
  const revision = personal ? getAccountSessionRevision() : 0;
  const current = () => !personal || (user === getAccountUserId() && revision === getAccountSessionRevision());
  let response: Response;
  try {
    response = await accountFetch(`${base}/grids/${operation}`, {
      method:'POST', headers:{'content-type':'application/json', ...(personal ? {'X-Notification-Account': String(user)} : {})}, body:JSON.stringify(request), signal,
    });
  } catch (error) {
    if ((error as Error)?.name === 'AbortError') throw error;
    const failure = normalizeApiFailure(error);
    throw apiFailureError(failure);
  }
  if (!current()) throw new DOMException('Session changed', 'AbortError');
  const body = await response.json().catch(() => null) as ({Code?:string;Message?:string}|null);
  if (!current()) throw new DOMException('Session changed', 'AbortError');
  if (!response.ok) {
    const failure = await responseFailure(response, body);
    if (personal && current() && failure.code === 'NOTIFICATION_ACCOUNT_CHANGED')
      window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    if (failure.code === 'NOTIFICATION_ACTION_REQUIRED') window.dispatchEvent(new Event('pts-notification-action-required'));
    throw apiFailureError(failure);
  }
  if (body === null) throw Error('Empty GridId API response');
  return body as T;
}
export const GridQueryProvider = {
  chooserMetadata: async (gridId:number, signal?:AbortSignal):Promise<GridChooserMetadata> =>
    readGridChooserMetadata(await post('chooser-metadata',{GridId:gridId},signal), gridId),
  query: async (request:GridQueryRequest,signal?:AbortSignal,rowIdColumnId?:number):Promise<GridQueryResponse> =>
    readGridQueryResponse(await post('query',request,signal), request.GridId, request.IncludeSchema, rowIdColumnId),
  distinct: (request:GridQueryRequest & {ColumnId:number},signal?:AbortSignal):Promise<{values:string[];totalDistinct:number;truncated:boolean}> => post('distinct-values',request,signal),
  export: (request:GridQueryRequest & {Format:string;ColumnIds?:number[];SelectedRowIds?:string[];HeaderLanguage?:string},signal?:AbortSignal):Promise<{content:string;mimeType:string;fileName:string}> => post('export',request,signal),
};
