export interface RoleFormValues {
  code: string;
  name: string;
  isActive: boolean;
  description: string | null;
}

export interface RoleEntity extends RoleFormValues {
  id: number;
  createdUtc: string;
  rowVersion: string;
}

export type RoleCreateRequest = RoleFormValues;
export type RolePatchRequest = Partial<RoleFormValues> & { rowVersion: string };

export function emptyRole(): RoleFormValues {
  return { code: '', name: '', isActive: true, description: null };
}
