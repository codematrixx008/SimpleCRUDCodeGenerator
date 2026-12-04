import type { CrudService } from '../../../framework/data/api/crudApi';
import type {
  CountryEntity,
  CountryCreateRequest,
  CountryPatchRequest,
} from '../model/CountryModel';

export type CountryDataProvider = CrudService<
  CountryEntity,
  number,
  CountryCreateRequest,
  CountryPatchRequest
>;
