import type { CrudService } from '../../../framework/data/api/crudApi';
import type {
  AddressEntity,
  AddressCreateRequest,
  AddressPatchRequest,
} from '../model/AddressModel';

export type AddressDataProvider = CrudService<
  AddressEntity,
  number,
  AddressCreateRequest,
  AddressPatchRequest
>;
