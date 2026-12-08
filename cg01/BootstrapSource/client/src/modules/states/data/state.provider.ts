import type { CrudService } from '../../../framework/data/api/crudApi';
import type { StateEntity, StateCreateRequest, StatePatchRequest } from '../model/StateModel';

export type StateDataProvider = CrudService<
  StateEntity,
  number,
  StateCreateRequest,
  StatePatchRequest
>;
