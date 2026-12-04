import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { CityEntity, CityCreateRequest, CityPatchRequest } from '../model/CityModel';
import type { CityDataProvider } from './city.provider';

export const CityApiProvider: CityDataProvider = createCrudApi<
  CityEntity,
  number,
  CityCreateRequest,
  CityPatchRequest
>('/cities');
