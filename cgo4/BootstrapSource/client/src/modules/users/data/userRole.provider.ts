import type { RequestOptions } from '../../../framework/data/api/crudApi';
import type { UserRoleAssignment } from '../model/UserRoleModel';
export interface UserRoleDataProvider {
  assign(userId: number, roleId: number, options?: RequestOptions): Promise<UserRoleAssignment>;
  remove(
    userId: number,
    assignmentIds: number[],
    options?: RequestOptions,
  ): Promise<{ removed: number }>;
}
