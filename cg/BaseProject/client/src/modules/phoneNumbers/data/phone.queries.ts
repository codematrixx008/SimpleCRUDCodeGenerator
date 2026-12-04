import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { EMPLOYEE_GRID_IDS } from '../../employee/config/employee.gridIds';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { PhoneService } from './phone.service';
import type { PhoneEntity, PhoneCreateRequest, PhonePatchRequest } from '../model/PhoneModel';
const linkedEmployeeList = { type: 'GridById' as const, id: String(EMPLOYEE_GRID_IDS.list) };
const errorResult = crudQueryError;
export const phoneApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getPhone: builder.query<PhoneEntity, number>({
      async queryFn(id, api) {
        try {
          return { data: await PhoneService.get(id, { signal: api.signal }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      providesTags: (_r, _e, id) => [{ type: 'BusinessDetail', id: `phone:${id}` }],
    }),
    addPhone: builder.mutation<PhoneEntity, PhoneCreateRequest>({
      async queryFn(v, api) {
        try {
          return { data: await PhoneService.create(v, { signal: api.signal }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: [
        linkedEmployeeList,
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.phoneList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.employeePhones) },
        { type: 'PhoneList', id: 'all' },
      ],
    }),
    savePhone: builder.mutation<
      PhoneEntity,
      { id: number; changes: PhonePatchRequest; employeeOwner?: string }
    >({
      async queryFn(a, api) {
        try {
          return {
            data: await PhoneService.update(a.id, a.changes, {
              signal: api.signal,
              headers: a.employeeOwner ? { 'X-PTS-Employee-Owner': a.employeeOwner } : undefined,
            }),
          };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: (_r, _e, a) => [
        linkedEmployeeList,
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.phoneList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.employeePhones) },
        { type: 'PhoneList', id: 'all' },
        { type: 'BusinessDetail', id: `phone:${a.id}` },
      ],
    }),
    deletePhone: builder.mutation<{ ok: boolean }, number | { id: number; employeeOwner: string }>({
      async queryFn(target, api) {
        try {
          const id = typeof target === 'number' ? target : target.id;
          const headers =
            typeof target === 'number'
              ? undefined
              : { 'X-PTS-Employee-Owner': target.employeeOwner };
          return { data: await PhoneService.remove(id, { signal: api.signal, headers }) };
        } catch (e) {
          return { error: errorResult(e) };
        }
      },
      invalidatesTags: (_r, _e, id) => [
        linkedEmployeeList,
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.phoneList) },
        { type: 'GridById', id: String(APPLICATION_GRID_IDS.employeePhones) },
        { type: 'PhoneList', id: 'all' },
        { type: 'BusinessDetail', id: `phone:${typeof id === 'number' ? id : id.id}` },
      ],
    }),
  }),
  overrideExisting: false,
});
export const {
  useGetPhoneQuery,
  useAddPhoneMutation,
  useSavePhoneMutation,
  useDeletePhoneMutation,
} = phoneApi;
