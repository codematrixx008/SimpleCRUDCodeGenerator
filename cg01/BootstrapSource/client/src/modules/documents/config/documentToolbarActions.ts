import { ownedGridToolbarActions } from '../../../framework/pageFramework/toolbar/toolbarDefaults';
export const retainedDocumentToolbarIds = { 'preview-retained': 10011, 'download-retained': 10012, 'restore-version': 10013, 'delete-document': 10014, 'restore-deleted': 10015, 'use-profile-version': 10016, 'refresh-retained': 10017 } as const;
const { 'preview-retained': preview, 'download-retained': download, 'restore-version': restore, 'delete-document': remove, 'restore-deleted': undelete, 'use-profile-version': use, 'refresh-retained': refresh } = retainedDocumentToolbarIds;
export const documentVersionActions = [...ownedGridToolbarActions, preview, download, restore, remove, refresh];
export const deletedDocumentActions = [...ownedGridToolbarActions, preview, download, undelete, refresh];
export const profileVersionActions = [...ownedGridToolbarActions, preview, download, use, refresh];
