import type { CrudService } from '../../../framework/data/api/crudApi';
import type { RoleEntity, RoleCreateRequest, RolePatchRequest } from '../model/RoleModel';

export type RoleDataProvider = CrudService<RoleEntity, number, RoleCreateRequest, RolePatchRequest>;
