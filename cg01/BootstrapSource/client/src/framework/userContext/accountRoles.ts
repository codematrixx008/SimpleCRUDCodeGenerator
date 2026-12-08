export interface AccountRole {
  roleId: number;
  roleCode: string;
  roleName: string;
}

const normalizeCode = (code: string) => code.toUpperCase();

export function createRoleHelpers(roles: readonly AccountRole[]) {
  const ids = new Set(roles.map(role => role.roleId));
  const codes = new Set(roles.map(role => normalizeCode(role.roleCode)));
  return {
    getRoleIds: () => [...ids],
    getRoleCodes: () => [...codes],
    hasRoleId: (id: number) => ids.has(id),
    hasRole: (code: string) => codes.has(normalizeCode(code)),
    hasAnyRoleId: (values: readonly number[]) => values.some(id => ids.has(id)),
    hasAllRoleIds: (values: readonly number[]) => values.every(id => ids.has(id)),
    hasAnyRole: (values: readonly string[]) => values.some(code => codes.has(normalizeCode(code))),
    hasAllRoles: (values: readonly string[]) => values.every(code => codes.has(normalizeCode(code))),
  };
}
