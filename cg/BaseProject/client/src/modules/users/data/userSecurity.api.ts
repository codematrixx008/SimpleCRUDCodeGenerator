import { apiRequest } from '../../../framework/data/api/crudApi';
import type { UserSecurityDataProvider } from './userSecurity.provider';
export const UserSecurityApiProvider: UserSecurityDataProvider = {
  get: (id, options) => apiRequest(`/users/${id}/security`, 'GET', undefined, options),
  apply: (id, input, options) =>
    apiRequest(`/users/${id}/security/actions`, 'POST', input, options),
};
