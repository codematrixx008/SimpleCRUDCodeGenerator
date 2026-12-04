import type { CrudService } from '../../../framework/data/api/crudApi';
import type { PhoneEntity, PhoneCreateRequest, PhonePatchRequest } from '../model/PhoneModel';

export type PhoneDataProvider = CrudService<
  PhoneEntity,
  number,
  PhoneCreateRequest,
  PhonePatchRequest
>;
