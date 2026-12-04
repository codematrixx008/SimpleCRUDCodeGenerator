import type { CrudService } from '../../../framework/data/api/crudApi';
import type { CityEntity, CityCreateRequest, CityPatchRequest } from '../model/CityModel';

export type CityDataProvider = CrudService<CityEntity, number, CityCreateRequest, CityPatchRequest>;
