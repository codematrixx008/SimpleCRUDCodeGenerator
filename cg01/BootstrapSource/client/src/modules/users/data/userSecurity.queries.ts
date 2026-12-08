import { appApi } from '../../../framework/data/api/appApi';
import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { UserSecurityService } from './userSecurity.service';
import type {
  UserSecurity,
  UserSecurityAction,
  UserSecurityResult,
} from '../model/UserSecurityModel';
const affectedGrids = [
  APPLICATION_GRID_IDS.userList,
  APPLICATION_GRID_IDS.userSessions,
  APPLICATION_GRID_IDS.userActivity,
  APPLICATION_GRID_IDS.userRoles,
  APPLICATION_GRID_IDS.roleUsers,
].map((id) => ({ type: 'GridById' as const, id: String(id) }));
export const userSecurityApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getUserSecurity: builder.query<UserSecurity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await UserSecurityService.get(id, { signal }) };
        } catch (e) {
          return { error: crudQueryError(e) };
        }
      },
      providesTags: (_r, _e, id) => [{ type: 'BusinessDetail', id: `user-security:${id}` }],
    }),
    applyUserSecurity: builder.mutation<
      UserSecurityResult,
      { id: number; input: UserSecurityAction }
    >({
      async queryFn({ id, input }, { signal }) {
        try {
          return { data: await UserSecurityService.apply(id, input, { signal }) };
        } catch (e) {
          return { error: crudQueryError(e) };
        }
      },
      invalidatesTags: (_r, _e, { id }) => [
        { type: 'BusinessDetail', id: `user-security:${id}` },
        { type: 'BusinessDetail', id: `user:${id}` },
        // Failed delivery can also commit Activity, so refresh after error responses too.
        ...affectedGrids,
      ],
    }),
  }),
});
export const { useGetUserSecurityQuery, useApplyUserSecurityMutation } = userSecurityApi;
