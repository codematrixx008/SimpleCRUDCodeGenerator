import { createCrudApi } from '../../../framework/data/api/crudApi';
import type {
  CountryEntity,
  CountryCreateRequest,
  CountryPatchRequest,
} from '../model/CountryModel';
import type { CountryDataProvider } from './country.provider';

export const CountryApiProvider: CountryDataProvider = createCrudApi<
  CountryEntity,
  number,
  CountryCreateRequest,
  CountryPatchRequest
>('/countries');
