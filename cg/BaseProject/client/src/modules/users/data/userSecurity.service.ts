import { UserSecurityApiProvider } from './userSecurity.api';
import type { UserSecurityDataProvider } from './userSecurity.provider';
export const UserSecurityService: UserSecurityDataProvider = UserSecurityApiProvider;
