import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { PhoneEntity, PhoneCreateRequest, PhonePatchRequest } from '../model/PhoneModel';
import type { PhoneDataProvider } from './phone.provider';

export const PhoneApiProvider: PhoneDataProvider = createCrudApi<
  PhoneEntity,
  number,
  PhoneCreateRequest,
  PhonePatchRequest
>('/phones');
