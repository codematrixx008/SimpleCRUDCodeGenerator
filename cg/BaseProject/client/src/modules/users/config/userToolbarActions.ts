import { ActionId } from 'my-bs-controls';
export const userRoleToolbarIds = { 'assign-role': 10001, 'remove-user-roles': 10002, 'refresh-user-roles': ActionId.Refresh } as const;
export const userSessionToolbarIds = { 'revoke-selected': 10003, 'revoke-all': 10004, 'refresh-user-section': ActionId.Refresh } as const;
export const userActivityToolbarIds = { 'refresh-user-section': ActionId.Refresh } as const;
const grid = [ActionId.Filter, ActionId.Sort, ActionId.ChooseColumns, ActionId.Settings] as const;
export const userRoleActions = [...grid, ...Object.values(userRoleToolbarIds)];
export const userSessionActions = [...grid, ...Object.values(userSessionToolbarIds)];
export const userActivityActions = [...grid, ...Object.values(userActivityToolbarIds)];
