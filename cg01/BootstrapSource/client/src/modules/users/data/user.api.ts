import { apiRequest } from '../../../framework/data/api/crudApi';
import type { UserEntity } from '../model/UserModel';
import type { UserDataProvider } from './user.provider';
export const UserApiProvider: UserDataProvider = {
  create: (values, options) => apiRequest<UserEntity>(`/users`, 'POST', values, options),
  get: (id, options) =>
    apiRequest<UserEntity>(`/users/${encodeURIComponent(id)}`, 'GET', undefined, options),
};
export function loadUserManagementAccess(signal?: AbortSignal) {
  return apiRequest<{ allowed: boolean; canWrite: boolean }>('/users/access', 'GET', undefined, { signal });
}
