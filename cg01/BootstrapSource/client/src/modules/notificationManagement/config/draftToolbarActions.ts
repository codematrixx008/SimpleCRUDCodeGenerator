import { ActionId } from 'my-bs-controls';
export const draftToolbarIds = { load: 10021, create: 10022, refresh: ActionId.Refresh } as const;
export const draftToolbarActions = Object.values(draftToolbarIds);
