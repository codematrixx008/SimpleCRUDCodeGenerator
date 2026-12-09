import { RoleApiProvider } from './role.api';
import type { RoleDataProvider } from './role.provider';

export const RoleService: RoleDataProvider = RoleApiProvider;
