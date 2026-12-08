export interface UserEntity {
  id: number;
  userCode: string;
  displayName: string;
  email: string | null;
  isActive: boolean;
  activatedUtc: string | null;
  createdUtc: string;
}
export type UserFormValues = UserEntity;
export type UserCreateRequest = Pick<UserEntity, "userCode" | "displayName" | "email" | "isActive">;
export const emptyUser = (): UserCreateRequest => ({ userCode: "", displayName: "", email: null, isActive: true });
