import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { DepartmentService } from './department.service';
import type {
  DepartmentEntity,
  DepartmentCreateRequest,
  DepartmentPatchRequest,
} from '../model/DepartmentModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.departmentList) };
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `department:${id}` });
const failure = crudQueryError;

export const departmentApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getDepartment: builder.query<DepartmentEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await DepartmentService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addDepartment: builder.mutation<DepartmentEntity, DepartmentCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await DepartmentService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveDepartment: builder.mutation<
      DepartmentEntity,
      { id: number; changes: DepartmentPatchRequest }
    >({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await DepartmentService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) => (result ? [grid, detail(id)] : []),
    }),
    deleteDepartment: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await DepartmentService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) => (result ? [grid, detail(id)] : []),
    }),
  }),
});

export const {
  useGetDepartmentQuery,
  useAddDepartmentMutation,
  useSaveDepartmentMutation,
  useDeleteDepartmentMutation,
} = departmentApi;
