import { createCrudApi } from '../../../framework/data/api/crudApi';
import type {
  AddressEntity,
  AddressCreateRequest,
  AddressPatchRequest,
} from '../model/AddressModel';
import type { AddressDataProvider } from './address.provider';

export const AddressApiProvider: AddressDataProvider = createCrudApi<
  AddressEntity,
  number,
  AddressCreateRequest,
  AddressPatchRequest
>('/addresses');
