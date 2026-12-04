import type { CrudService } from '../../../framework/data/api/crudApi';
import type { UserEntity, UserCreateRequest } from '../model/UserModel';
export type UserDataProvider = Pick<CrudService<UserEntity, number, UserCreateRequest, never>, 'get' | 'create'>;
