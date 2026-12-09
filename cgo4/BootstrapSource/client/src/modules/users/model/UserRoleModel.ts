export interface UserRoleValues {
  roleId: number | null;
}
export interface UserRoleAssignment {
  id: number;
  userId: number;
  roleId: number;
  assignedByUserId: number;
  assignedUtc: string;
}
