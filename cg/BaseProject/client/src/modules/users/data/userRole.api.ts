import { apiRequest } from '../../../framework/data/api/crudApi';
import type { UserRoleDataProvider } from './userRole.provider';
export const UserRoleApiProvider: UserRoleDataProvider = {
  assign: (id, roleId, options) => apiRequest(`/users/${id}/roles`, 'POST', { roleId }, options),
  remove: (id, assignmentIds, options) =>
    apiRequest(`/users/${id}/roles/remove`, 'POST', { assignmentIds }, options),
};
