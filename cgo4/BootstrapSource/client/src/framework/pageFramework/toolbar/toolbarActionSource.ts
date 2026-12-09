import { responseFailure, apiFailureError } from '../../data/api/apiFailure';
import { accountFetch } from '../../userContext/accountSession';
import { parseToolbarOverrides, type ToolbarVisibilityOverride } from './toolbarVisibility';

/** Only presentation configuration comes over HTTP, never executable handlers. */
export async function fetchToolbarOverrides(apiUrl: string, childTabId: number, signal: AbortSignal, sectionId?: string): Promise<ToolbarVisibilityOverride[]> {
  const query = new URLSearchParams({ childTabId: String(childTabId) });
  if (sectionId !== undefined) query.set('sectionId', sectionId);
  const path = sectionId === undefined ? 'toolbar-actions' : 'section-toolbar-actions';
  const response = await accountFetch(`${apiUrl}/${path}?${query}`, { method: 'GET', cache: 'no-store', signal });
  if (!response.ok) throw apiFailureError(await responseFailure(response));
  return parseToolbarOverrides(await response.json(), childTabId, sectionId);
}
