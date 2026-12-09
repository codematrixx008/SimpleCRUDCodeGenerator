import { crudQueryError } from '../../../framework/data/api/crudSaveFailure';
import { APPLICATION_GRID_IDS } from '../../../../packages/grid-query-core/src/application-grid-ids.mjs';
import { appApi } from '../../../framework/data/api/appApi';
import { CountryService } from './country.service';
import type {
  CountryEntity,
  CountryCreateRequest,
  CountryPatchRequest,
} from '../model/CountryModel';

const grid = { type: 'GridById' as const, id: String(APPLICATION_GRID_IDS.countryList) };
const detail = (id: number) => ({ type: 'BusinessDetail' as const, id: `country:${id}` });
const failure = crudQueryError;

export const countryApi = appApi.injectEndpoints({
  endpoints: (builder) => ({
    getCountry: builder.query<CountryEntity, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await CountryService.get(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      providesTags: (_result, _error, id) => [detail(id)],
    }),
    addCountry: builder.mutation<CountryEntity, CountryCreateRequest>({
      async queryFn(values, { signal }) {
        try {
          return { data: await CountryService.create(values, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result) => (result ? [grid] : []),
    }),
    saveCountry: builder.mutation<CountryEntity, { id: number; changes: CountryPatchRequest }>({
      async queryFn({ id, changes }, { signal }) {
        try {
          return { data: await CountryService.update(id, changes, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, { id }) => (result ? [grid, detail(id)] : []),
    }),
    deleteCountry: builder.mutation<{ ok: boolean }, number>({
      async queryFn(id, { signal }) {
        try {
          return { data: await CountryService.remove(id, { signal }) };
        } catch (error) {
          return { error: failure(error) };
        }
      },
      invalidatesTags: (result, _error, id) => (result ? [grid, detail(id)] : []),
    }),
  }),
});

export const {
  useGetCountryQuery,
  useAddCountryMutation,
  useSaveCountryMutation,
  useDeleteCountryMutation,
} = countryApi;
