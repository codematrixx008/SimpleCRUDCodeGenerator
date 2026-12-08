import { accountFetch } from '../../userContext/accountSession';
import { employeeEnvironment } from '../../../app/config/runtimeEnv';
import { normalizeApiFailure, responseFailure, type FailureCategory } from './apiFailure';

export interface RequestOptions {
  signal?: AbortSignal;
  headers?: Record<string, string>;
}

export interface ApiIssue { field: string; code: string; params?: Record<string, string | number> }

export class ApiRequestError extends Error {
  constructor(message: string, public readonly status: number, public readonly errors?: Record<string, string>,
    public readonly code?: string, public readonly issues?: ApiIssue[], public readonly traceId?: string,
    public readonly category: FailureCategory = 'http') {
    super(message + (traceId && !message.endsWith(` (Reference: ${traceId})`) ? ` (Reference: ${traceId})` : ''));
  }
}

export async function apiRequest<T>(
  path: string, method = 'GET', body?: unknown, options?: RequestOptions,
): Promise<T> {
  const multipart = body instanceof FormData;
  let response: Response;
  try { response = await accountFetch(`${employeeEnvironment.employeeGridApiUrl}${path}`, {
    method,
    signal: options?.signal,
    headers: { ...(body === undefined || multipart ? {} : { 'content-type': 'application/json' }), ...options?.headers },
    body: body === undefined || multipart ? body : JSON.stringify(body),
  }); } catch (error) {
    const failure = normalizeApiFailure(error);
    if (failure.category === 'cancelled') throw error;
    throw new ApiRequestError(failure.message, 0, undefined, undefined, undefined, undefined, failure.category);
  }
  const value = await response.json().catch(() => null);
  if (!response.ok) {
    const failure = await responseFailure(response, value);
    if (failure.code === 'NOTIFICATION_ACTION_REQUIRED') window.dispatchEvent(new Event('pts-notification-action-required'));
    throw new ApiRequestError(failure.message, response.status, failure.errors, failure.code, failure.issues, failure.traceId, failure.category);
  }
  return value as T;
}

export interface CrudService<TEntity, TId extends string | number, TCreate, TUpdate> {
  get(id: TId, options?: RequestOptions): Promise<TEntity>;
  create(values: TCreate, options?: RequestOptions): Promise<TEntity>;
  update(id: TId, changes: TUpdate, options?: RequestOptions): Promise<TEntity>;
  remove(id: TId, options?: RequestOptions): Promise<{ ok: boolean }>;
}

export function createCrudApi<TEntity, TId extends string | number, TCreate, TUpdate>(
  resource: string, updateMethod: 'PATCH' | 'PUT' = 'PATCH',
): CrudService<TEntity, TId, TCreate, TUpdate> {
  const recordPath = (id: TId) => `${resource}/${encodeURIComponent(id)}`;
  return {
    get: (id, options) => apiRequest<TEntity>(recordPath(id), 'GET', undefined, options),
    create: (values, options) => apiRequest<TEntity>(resource, 'POST', values, options),
    update: (id, changes, options) => apiRequest<TEntity>(recordPath(id), updateMethod, changes, options),
    remove: (id, options) => apiRequest<{ ok: boolean }>(recordPath(id), 'DELETE', undefined, options),
  };
}
