import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { StateService } from './state.service';
import type { StateEntity, StateCreateRequest, StatePatchRequest } from '../model/StateModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.stateList) };
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `state:${id}` });
const failure = crudQueryError;

export const stateApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getState: builder.query<StateEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await StateService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addState: builder.mutation<StateEntity, StateCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await StateService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveState: builder.mutation<StateEntity, { id: number; changes: StatePatchRequest }>({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await StateService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) => (result ? [grid, detail(id)] : []),
    }),
    deleteState: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await StateService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) => (result ? [grid, detail(id)] : []),
    }),
  }),
});

export const {
  useGetStateQuery,
  useAddStateMutation,
  useSaveStateMutation,
  useDeleteStateMutation,
} = stateApi;
