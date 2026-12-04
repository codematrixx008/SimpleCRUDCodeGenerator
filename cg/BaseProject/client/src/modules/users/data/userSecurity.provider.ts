import type { RequestOptions } from '../../../framework/data/api/crudApi';
import type {
  UserSecurity,
  UserSecurityAction,
  UserSecurityResult,
} from '../model/UserSecurityModel';
export interface UserSecurityDataProvider {
  get(id: number, options?: RequestOptions): Promise<UserSecurity>;
  apply(
    id: number,
    input: UserSecurityAction,
    options?: RequestOptions,
  ): Promise<UserSecurityResult>;
}
