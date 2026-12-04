import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { CityService } from './city.service';
import type { CityEntity, CityCreateRequest, CityPatchRequest } from '../model/CityModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.cityList) };
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `city:${id}` });
const failure = crudQueryError;

export const cityApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getCity: builder.query<CityEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await CityService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addCity: builder.mutation<CityEntity, CityCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await CityService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveCity: builder.mutation<CityEntity, { id: number; changes: CityPatchRequest }>({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await CityService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) => (result ? [grid, detail(id)] : []),
    }),
    deleteCity: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await CityService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) => (result ? [grid, detail(id)] : []),
    }),
  }),
});

export const { useGetCityQuery, useAddCityMutation, useSaveCityMutation, useDeleteCityMutation } =
  cityApi;
