import { appApi } from '../../../framework/data/api/appApi';
import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { UserRoleService } from './userRole.service';
import type { UserRoleAssignment } from '../model/UserRoleModel';
const affectedGrids = [1027, 1028, 1029].map((id) => ({
  type: 'GridById' as const,
  id: String(id),
}));
export const userRoleApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    assignUserRole: builder.mutation<UserRoleAssignment, { userId: number; roleId: number }>({
      async queryFn({ userId, roleId }, { signal }) {
        try {
          return { data: await UserRoleService.assign(userId, roleId, { signal }) };
        } catch (e) {
          return { error: crudQueryError(e) };
        }
      },
      invalidatesTags: (result) => (result ? affectedGrids : []),
    }),
    removeUserRoles: builder.mutation<
      { removed: number },
      { userId: number; assignmentIds: number[] }
    >({
      async queryFn({ userId, assignmentIds }, { signal }) {
        try {
          return { data: await UserRoleService.remove(userId, assignmentIds, { signal }) };
        } catch (e) {
          return { error: crudQueryError(e) };
        }
      },
      invalidatesTags: (result) => (result ? affectedGrids : []),
    }),
  }),
});
export const { useAssignUserRoleMutation, useRemoveUserRolesMutation } = userRoleApi;
