import type { AppNavigationState } from '../../navigation/appNavigation';
import { searchExecutionScope } from '../topNav/services/searchIntent';

export function customSearchScope(navigation: AppNavigationState, gridId: number, context: Parameters<typeof searchExecutionScope>[0], userId: number, revision: number, ownContextKey?: string) {
  // Supported targets are unowned Lists. Their selected row is not an owner.
  const contexts = Object.entries(navigation.contextIds ?? {})
    .filter(([key]) => key !== ownContextKey)
    .sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify(['custom-search-v1', navigation.workspace, navigation.parentId, navigation.childId, gridId, searchExecutionScope(context, userId), revision, contexts]);
}

export function customDialogKey(pageKey: string, formId: string) {
  return JSON.stringify(['custom-search-dialog-v1', pageKey, formId]);
}

export function isCustomDialogKey(key: string | null) {
  return Boolean(key?.startsWith('["custom-search-dialog-v1",'));
}
