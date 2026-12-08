import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { appApi } from '../../../framework/data/api/appApi';
import { UserService } from './user.service';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import type { UserEntity, UserCreateRequest } from '../model/UserModel';
export const userApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    addUser: builder.mutation<UserEntity, UserCreateRequest>({
      async queryFn(values, { signal }) {
        try { return { data: await UserService.create(values, { signal }) }; }
        catch (error) { return { error: crudQueryError(error) }; }
      },
      invalidatesTags: (result) => result ? [{ type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.userList) }] : [],
    }),
    getUser: builder.query<UserEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await UserService.get(id, { signal }) };
        } catch (error) {
          return { error: crudQueryError(error) };
        }
      },
      providesTags: (_result, _error, id) => [
        { type: 'BusinessDetail' as const, id: `user:${id}` },
      ],
    }),
  }),
});
export const { useGetUserQuery, useAddUserMutation } = userApi;
