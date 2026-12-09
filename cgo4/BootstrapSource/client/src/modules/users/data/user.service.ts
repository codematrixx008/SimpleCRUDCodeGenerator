import { UserApiProvider } from './user.api';
import type { UserDataProvider } from './user.provider';
export const UserService: UserDataProvider = UserApiProvider;
