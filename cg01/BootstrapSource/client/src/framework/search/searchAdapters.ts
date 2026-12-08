import type { BsSearchCriteria } from 'my-bs-controls';
export function matchesRecordSearch(record: Record<string, unknown>, criteria?: BsSearchCriteria) {
  const q = criteria?.text?.trim().toLocaleLowerCase();
  return !q || Object.values(record).some(value => value != null && typeof value !== 'object' && String(value).toLocaleLowerCase().includes(q));
}

