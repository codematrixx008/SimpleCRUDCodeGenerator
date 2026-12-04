import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { StateEntity, StateCreateRequest, StatePatchRequest } from '../model/StateModel';
import type { StateDataProvider } from './state.provider';

export const StateApiProvider: StateDataProvider = createCrudApi<
  StateEntity,
  number,
  StateCreateRequest,
  StatePatchRequest
>('/states');
