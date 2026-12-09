import { ApiRequestError } from '../../../framework/data/api/crudApi';
import { previewRecordTag } from '../preview/employeePreview.tags';
/** Existing ptsOffice RTK Query caching stays in this file. No second cache/store. */
import { appApi } from '../../../framework/data/api/appApi';
import { EmployeeService } from './employee.service';
import type {
  EmployeeEntity,
  EmployeeCreateRequest,
  EmployeePatchRequest,
} from '../model/EmployeeModel';
import type { FetchBaseQueryError } from '@reduxjs/toolkit/query';
import { EMPLOYEE_GRID_IDS } from '../config/employee.gridIds';

const employeeGridTags = [EMPLOYEE_GRID_IDS.list].map((id) => ({
  type: 'GridById' as const,
  id: String(id),
}));

function queryError(error: unknown): FetchBaseQueryError {
  const issue = error instanceof ApiRequestError ? error : undefined;
  return {
    status: 'CUSTOM_ERROR',
    error: issue?.message || String(error),
    data: {
      status: issue?.status ?? null,
      errors: issue?.errors,
      code: issue?.code,
      issues: issue?.issues,
      traceId: issue?.traceId,
      category: issue?.category,
    },
  };
}

export const employeeApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getEmployee: builder.query<EmployeeEntity, number>({
      async queryFn(employeeId, api) {
        try {
          return { data: await EmployeeService.get(employeeId, { signal: api.signal }) };
        } catch (error) {
          return { error: queryError(error) };
        }
      },
      providesTags: (_data, _error, employeeId) => [
        { type: 'EmployeeDetail', id: employeeId },
        previewRecordTag('employees', employeeId),
      ],
    }),
    addEmployee: builder.mutation<EmployeeEntity, EmployeeCreateRequest>({
      async queryFn(values, api) {
        try {
          return { data: await EmployeeService.create(values, { signal: api.signal }) };
        } catch (error) {
          return { error: queryError(error) };
        }
      },
      invalidatesTags: (result) =>
        result
          ? [
              ...employeeGridTags,
              { type: 'EmployeeList', id: 'all' },
              previewRecordTag('employees', result.employeeId),
            ]
          : [],
    }),
    saveEmployee: builder.mutation<
      EmployeeEntity,
      { employeeId: number; changes: EmployeePatchRequest }
    >({
      async queryFn({ employeeId, changes }, api) {
        try {
          return {
            data: await EmployeeService.update(employeeId, changes, { signal: api.signal }),
          };
        } catch (error) {
          return { error: queryError(error) };
        }
      },
      invalidatesTags: (result, _error, { employeeId }) =>
        result
          ? [
              ...employeeGridTags,
              { type: 'EmployeeList', id: 'all' },
              { type: 'EmployeeDetail', id: employeeId },
              previewRecordTag('employees', employeeId),
            ]
          : [],
    }),
    deleteEmployee: builder.mutation<{ ok: boolean }, number>({
      async queryFn(employeeId, api) {
        try {
          return { data: await EmployeeService.remove(employeeId, { signal: api.signal }) };
        } catch (error) {
          return { error: queryError(error) };
        }
      },
      invalidatesTags: (result, _error, employeeId) =>
        result
          ? [
              ...employeeGridTags,
              { type: 'EmployeeList', id: 'all' },
              { type: 'EmployeeDetail', id: employeeId },
              previewRecordTag('employees', employeeId),
            ]
          : [],
    }),
  }),
  overrideExisting: false,
});
export const {
  useGetEmployeeQuery,
  useAddEmployeeMutation,
  useSaveEmployeeMutation,
  useDeleteEmployeeMutation,
} = employeeApi;
