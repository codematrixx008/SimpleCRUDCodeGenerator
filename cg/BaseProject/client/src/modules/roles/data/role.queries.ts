import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { RoleService } from './role.service';
import type { RoleEntity, RoleCreateRequest, RolePatchRequest } from '../model/RoleModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.roleList) };
const membershipGrids = [APPLICATION_GRID_IDS.userRoles, APPLICATION_GRID_IDS.roleUsers].map(
  (id) => ({ type: 'GridById' as const, id: String(id) }),
);
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `role:${id}` });
const failure = crudQueryError;

export const roleApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getRole: builder.query<RoleEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await RoleService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addRole: builder.mutation<RoleEntity, RoleCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await RoleService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveRole: builder.mutation<RoleEntity, { id: number; changes: RolePatchRequest }>({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await RoleService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) =>
        result ? [grid, detail(id), ...membershipGrids] : [],
    }),
    deleteRole: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await RoleService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) =>
        result ? [grid, detail(id), ...membershipGrids] : [],
    }),
  }),
});

export const { useGetRoleQuery, useAddRoleMutation, useSaveRoleMutation, useDeleteRoleMutation } =
  roleApi;
