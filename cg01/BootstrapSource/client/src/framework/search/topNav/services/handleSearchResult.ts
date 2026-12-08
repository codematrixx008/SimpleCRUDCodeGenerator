import type { BsEnterpriseAcceptedPage } from 'my-bs-controls/enterprise-grid';
import type { AppNavigationState } from '../../../navigation/appNavigation';
import { topSearchTargets, topSearchTargetKey } from './resolveSearchTargets';
import { consumeSearchIntent, peekSearchIntent, searchIntentKey } from './searchIntent';

/** Deterministic 0 / 1 / many decision; no data fetching or response ownership. */
export function handleSearchResult(
  current: AppNavigationState,
  event: BsEnterpriseAcceptedPage<Record<string, unknown>>,
  openRecord: (id:string) => void,
  executionScope = '',
) {
  const term = current.listSearchText;
  if (!term || event.request.page !== 0) return;
  const armed = peekSearchIntent(searchIntentKey(current, executionScope), term);
  if (!armed || event.request.queryTag !== armed.tag) return;
  // The first accepted response consumes the intent even if its count is malformed;
  // an ordinary Retry must never unexpectedly auto-open Detail.
  if (!consumeSearchIntent(armed.tag)) return;
  if (!Number.isSafeInteger(event.totalCount) || (event.totalCount ?? -1) < 0) return;
  const resultCount = event.totalCount!;
  if (resultCount !== 1 || !Array.isArray(event.rows) || event.rows.length !== 1 || typeof event.rowId !== 'string' || !event.rowId.trim()) return;
  const target = topSearchTargets(current).find(item => item.key === topSearchTargetKey(current));
  if (!target?.module.loadRecords || target.module.disabled ||
      target.module.access?.view === false || target.module.access?.enabled === false) return;
  const eligibleDetails = target.module.children.filter(leaf =>
    leaf.kind === 'details' && (leaf.allowsCreate || leaf.requiresRecord) &&
    !leaf.disabled && leaf.access?.view !== false && leaf.access?.enabled !== false);
  if (eligibleDetails.length !== 1) return;
  openRecord(event.rowId);
}
