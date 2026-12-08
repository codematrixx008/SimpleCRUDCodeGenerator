import { accountFetch } from '../../userContext/accountSession';
import { normalizeApiFailure } from './apiFailure';
import { apiConnectivityMonitor } from '../../connectivity/apiConnectivityMonitor';
import { getAccountSessionRevision } from '../../userContext/accountSession';
import { compactAppGridQuery } from '../../pageFramework/grid/appGridQuery';
import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from '@reduxjs/toolkit/query/react';
import {
  isCompleteEmployee,
  type AppDataContext,
  type ScopedGridQuery,
  type AppGridPage,
  type DetailArgs,
  type VersionedEmployee,
  type DetailResolution,
  type CollectionArgs,
  type CollectionSaveArgs,
  type EmployeeSaveArgs,
  type AdjacentArgs,
  type AdjacentResult,
  type AppCapabilities,
  type AppModules,
} from './contracts';

const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extra,
) => {
  const context = (api.getState() as { dataContext: AppDataContext }).dataContext;
  const request = typeof args === 'string' ? { url: args } : args;
  if (
    request.body &&
    typeof request.body === 'object' &&
    'scopeKey' in request.body &&
    request.body.scopeKey !== context.scopeKey
  )
    return { error: { status: 403, data: { message: 'Request belongs to another access scope' } } };
  if (request.params?.scopeKey && request.params.scopeKey !== context.scopeKey)
    return { error: { status: 403, data: { message: 'Query belongs to another access scope' } } };
  const result = await fetchBaseQuery({
    baseUrl: context.baseUrl,
    fetchFn: accountFetch,
    credentials: 'include',
    timeout: 15000,
    prepareHeaders: (headers) => {
      headers.set('X-App-Scope', context.scopeKey);
      return headers;
    },
  })(request, api, extra);
  if (result.error) {
    // RTK-generated TIMEOUT_ERROR can occur after it aborts fetch. The shared fetch correctly
    // ignores AbortError; only this specific RTK timeout needs a separate health probe hint.
    if (result.error.status === 'TIMEOUT_ERROR') {
      apiConnectivityMonitor.observe({ revision: getAccountSessionRevision(),
        path: new URL(request.url, window.location.origin).pathname, category: 'timeout' });
    }
    const failure = normalizeApiFailure(result.error, undefined, result.meta?.response?.headers.get('X-Request-ID'));
    const prior = result.error.data && typeof result.error.data === 'object' ? result.error.data : {};
    return { ...result, error: { ...result.error, data: { ...prior, ...failure } } as FetchBaseQueryError };
  }
  return result;
};
const tagId = (scope: string, id: string) => JSON.stringify([scope, id]);
let cachedDetail: (state: unknown, args: DetailArgs) => VersionedEmployee | undefined = () =>
  undefined;
let refreshDetail: (dispatch: unknown, args: DetailArgs) => void = () => undefined;
let publishDetail: (
  dispatch: unknown,
  args: DetailArgs,
  data: VersionedEmployee,
) => Promise<void> = async () => undefined;
const invalid = (message: string): { error: FetchBaseQueryError } => ({
  error: { status: 'CUSTOM_ERROR', error: message },
});

/** One backend cache. Domain endpoints are app-owned; neutral controls import no API. */
export const appApi = createApi({
  reducerPath: 'appApi',
  baseQuery,
  keepUnusedDataFor: 60,
  tagTypes: ['RecordPreview', 'EmployeeList', 'EmployeeDetail', 'Adjacent', 'Distinct', 'Modules', 'Capabilities', 'DepartmentList', 'DepartmentDetail', 'GridById', 'BusinessDetail', 'HouseholdList', 'HouseholdDetail', 'PhoneList', 'AddressList'],
  endpoints: (builder) => ({
    getEmployeeGrid: builder.query<AppGridPage, ScopedGridQuery>({
      keepUnusedDataFor: 5,
      query: (body) => ({ url: '/employees/grid', method: 'POST', body: compactAppGridQuery(body) }),
      providesTags: (_data, _error, arg) => [{ type: 'EmployeeList', id: arg.scopeKey }],
    }),
    getEmployeeDetail: builder.query<VersionedEmployee, DetailArgs>({
      async queryFn(args, api, _extra, query) {
        const prior = cachedDetail(api.getState(), args);
        const response = await query({
          url: '/employees/detail/resolve',
          method: 'POST',
          body: { ...args, knownVersion: prior?.recordVersion },
        });
        if (response.error) return { error: response.error };
        const result = response.data as DetailResolution;
        if (result?.id !== args.id) return invalid('Detail identity mismatch');
        if (result.status === 'not_modified')
          return isCompleteEmployee(prior, args.id) && prior.recordVersion === result.recordVersion
            ? { data: prior }
            : invalid('Unchanged response requires matching complete cached detail');
        if (result.status === 'not_found')
          return { error: { status: 404, data: { message: 'Employee not found' } } };
        return result.status === 'updated' &&
          isCompleteEmployee(result.data, args.id) &&
          result.data.recordVersion === result.recordVersion
          ? { data: result.data }
          : invalid('Incomplete or inconsistent Employee detail');
      },
      providesTags: (_data, _error, arg) => [
        { type: 'EmployeeDetail', id: tagId(arg.scopeKey, arg.id) },
      ],
    }),
    updateEmployee: builder.mutation<VersionedEmployee, EmployeeSaveArgs>({
      async queryFn(args, api, _extra, query) {
        const response = await query({
          url: `/employees/${encodeURIComponent(args.id)}`,
          method: 'PATCH',
          headers: { 'If-Match': `"${args.expectedVersion}"` },
          body: { scopeKey: args.scopeKey, changes: args.changes },
        });
        if (response.error) {
          if (response.error.status === 409 || response.error.status === 412)
            refreshDetail(api.dispatch, { scopeKey: args.scopeKey, id: args.id });
          return { error: response.error };
        }
        if (!isCompleteEmployee(response.data, args.id)) return invalid('Invalid saved Employee');
        // Await canonical cache publication before mutation unwrap permits draft clear/navigation.
        await publishDetail(api.dispatch, { id: args.id, scopeKey: args.scopeKey }, response.data);
        return { data: response.data };
      },
      invalidatesTags: (result, _err, arg) =>
        result
          ? [
              { type: 'EmployeeList', id: arg.scopeKey },
              { type: 'Adjacent', id: arg.scopeKey },
              { type: 'Distinct', id: arg.scopeKey },
            ]
          : [],
    }),
    createEmployee: builder.mutation<
      VersionedEmployee,
      { scopeKey: string; employee: EmployeeSaveArgs['changes'] }
    >({
      async queryFn(args, api, _extra, query) {
        const response = await query({ url: '/employees', method: 'POST', body: args });
        if (response.error) return { error: response.error };
        if (!isCompleteEmployee(response.data)) return invalid('Invalid created Employee');
        await publishDetail(
          api.dispatch,
          { id: response.data.id, scopeKey: args.scopeKey },
          response.data,
        );
        return { data: response.data };
      },
      invalidatesTags: (data, _error, arg) =>
        data ? [{ type: 'EmployeeList', id: arg.scopeKey }] : [],
    }),
    deleteEmployees: builder.mutation<{ deleted: string[] }, { scopeKey: string; ids: string[] }>({
      query: (body) => ({ url: '/employees/delete', method: 'POST', body }),
      invalidatesTags: (data, _error, arg) =>
        data
          ? [
              { type: 'EmployeeList', id: arg.scopeKey },
              { type: 'Adjacent', id: arg.scopeKey },
              { type: 'Distinct', id: arg.scopeKey },
              ...arg.ids.map((id) => ({
                type: 'EmployeeDetail' as const,
                id: tagId(arg.scopeKey, id),
              })),
            ]
          : [],
    }),
    getAdjacent: builder.query<AdjacentResult, AdjacentArgs>({
      query: (body) => ({ url: '/employees/adjacent', method: 'POST', body: { ...compactAppGridQuery(body), id: body.id } }),
      providesTags: (_d, _e, arg) => [{ type: 'Adjacent', id: arg.scopeKey }],
    }),
    getDistinct: builder.query<
      { values: string[]; totalDistinct: number; truncated: boolean },
      Omit<ScopedGridQuery, 'page' | 'pageSize'> & { columnId: string }
    >({
      query: (body) => ({ url: '/employees/distinct', method: 'POST', body: { ...compactAppGridQuery(body), columnId: body.columnId } }),
      providesTags: (_d, _e, arg) => [{ type: 'Distinct', id: arg.scopeKey }],
    }),
    exportEmployees: builder.mutation<
      { content: string; fileName: string; mimeType: string },
      Omit<ScopedGridQuery, 'page' | 'pageSize'> & {
        format: 'csv' | 'json' | 'xls';
        selectedIds?: string[];
        columnIds?: string[];
      }
    >({
      query: (body) => ({ url: '/employees/export', method: 'POST', body: { ...compactAppGridQuery(body), format: body.format, selectedIds: body.selectedIds, columnIds: body.columnIds } }),
    }),
    getCapabilities: builder.query<AppCapabilities, string>({
      query: (scopeKey) => ({ url: '/capabilities', params: { scopeKey } }),
      providesTags: ['Capabilities'],
    }),
    getCollectionSummary: builder.query<Record<string, number>, string>({
      query: (scopeKey) => ({ url: '/modules/summary', params: { scopeKey } }),
      providesTags: (_data, _error, scopeKey) => [{ type: 'Modules', id: 'summary:' + scopeKey }],
    }),
    getContextLinks: builder.query<NonNullable<import('../appData.types').StoreState['contextLinks']>, string>({
      query: scopeKey => ({ url: '/context-links', params: { scopeKey } }),
      providesTags: (_data, _error, scopeKey) => [{ type: 'Modules', id: 'links:' + scopeKey }],
    }),
    getOwnedRecord: builder.query<import('../appData.types').GenericRecord, CollectionArgs & { id: string; contextIds: Record<string, string> }>({
      query: ({ moduleId, id, scopeKey, contextIds }) => ({ url: `/modules/${moduleId}/owned-records/${encodeURIComponent(id)}`,
        params: { scopeKey, contextIds: JSON.stringify(contextIds) } }),
    }),
    mutateOwnedCollection: builder.mutation<import('./contracts').OwnedCollectionSnapshot, import('./contracts').OwnedCollectionMutation>({
      async queryFn(args, api, _extra, query) {
        const response = await query({ url: `/modules/${args.moduleId}/owned-records`, method: 'POST', body: args });
        if (response.error) return { error: response.error };
        const snapshot = response.data as import('./contracts').OwnedCollectionSnapshot;
        if (!snapshot || !Array.isArray(snapshot.rows) || !snapshot.contextLinks) return invalid('Invalid owned collection response');
        await api.dispatch(appApi.util.upsertQueryData('getCollection', { scopeKey: args.scopeKey, moduleId: args.moduleId }, snapshot.rows));
        await api.dispatch(appApi.util.upsertQueryData('getContextLinks', args.scopeKey, snapshot.contextLinks));
        return { data: snapshot };
      },
      invalidatesTags: (_data, _error, args) => [{ type: 'Modules', id: 'summary:' + args.scopeKey }],
    }),
    getCollection: builder.query<import('../appData.types').GenericRecord[], CollectionArgs>({
      query: ({ scopeKey, moduleId }) => ({
        url: `/modules/${encodeURIComponent(moduleId)}`,
        params: { scopeKey },
      }),
      providesTags: (_data, _error, arg) => [
        { type: 'Modules', id: JSON.stringify([arg.scopeKey, arg.moduleId]) },
      ],
    }),
    saveCollection: builder.mutation<import('../appData.types').GenericRecord[], CollectionSaveArgs>({
      query: (body) => ({
        url: `/modules/${encodeURIComponent(body.moduleId)}`,
        method: 'PUT',
        body,
      }),
      invalidatesTags: (_data, _error, arg) => [{ type: 'Modules', id: 'summary:' + arg.scopeKey }],
    }),
    getModules: builder.query<AppModules, string>({
      query: (scopeKey) => ({ url: '/modules', params: { scopeKey } }),
      providesTags: ['Modules'],
    }),
    saveModules: builder.mutation<AppModules, { scopeKey: string; modules: AppModules }>({
      query: (body) => ({ url: '/modules', method: 'PUT', body }),
      invalidatesTags: ['Modules'],
    }),
  }),
});
// Refetch in place: invalidating an unsubscribed cache entry would remove the
// base record while an immediate-write draft still needs to display over it.
refreshDetail = (dispatch, args) => {
  const request = (dispatch as (action: unknown) => { unwrap(): Promise<unknown> })(
    appApi.endpoints.getEmployeeDetail.initiate(args, { subscribe: false, forceRefetch: true }),
  );
  void request.unwrap().catch(() => undefined);
};
cachedDetail = (state, args) =>
  appApi.endpoints.getEmployeeDetail.select(args)(state as never).data;
publishDetail = async (dispatch, args, data) => {
  await (dispatch as (action: unknown) => Promise<unknown>)(
    appApi.util.upsertQueryData('getEmployeeDetail', args, data),
  );
};
export const {
  useGetEmployeeGridQuery,
  useGetEmployeeDetailQuery,
  useGetCapabilitiesQuery,
  useGetAdjacentQuery,
  useGetModulesQuery,
  useGetCollectionSummaryQuery,
} = appApi;
