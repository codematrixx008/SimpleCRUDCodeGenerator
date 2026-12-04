import { createCrudApi } from '../../../framework/data/api/crudApi';
import type { RoleEntity, RoleCreateRequest, RolePatchRequest } from '../model/RoleModel';
import type { RoleDataProvider } from './role.provider';

export const RoleApiProvider: RoleDataProvider = createCrudApi<
  RoleEntity,
  number,
  RoleCreateRequest,
  RolePatchRequest
>('/roles');
