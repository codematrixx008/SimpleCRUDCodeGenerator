import { getAccountUserId } from '../userContext/accountSession';
import type { AppNavigationState } from './appNavigation';

// Capture before account-provider remounts or canonical route normalization.
export const initialNavigationAddress = window.location.pathname + window.location.search;

export function navigationStorageKey(kind: string) {
  return `pts.navigation.v1:${window.location.origin}:${import.meta.env.BASE_URL}:${getAccountUserId()}:${kind}`;
}
export function readNavigationPreference<T>(kind: string, valid: (value: unknown) => value is T, fallback: T): T {
  try { const value: unknown = JSON.parse(localStorage.getItem(navigationStorageKey(kind)) ?? 'null'); return valid(value) ? value : fallback; }
  catch { return fallback; }
}
export function writeNavigationPreference(kind: string, value: unknown) {
  try { localStorage.setItem(navigationStorageKey(kind), JSON.stringify(value)); } catch { /* Storage is optional. */ }
}
export function validSavedNavigation(value: unknown): value is AppNavigationState {
  if (!value || typeof value !== 'object') return false;
  const v = value as AppNavigationState;
  return typeof v.workspace === 'string' && v.workspace.length < 80 && Number.isSafeInteger(v.parentId) && Number.isSafeInteger(v.childId)
    && typeof v.recordId === 'string' && /^\d{1,10}$/.test(v.recordId) && Number(v.recordId) > 0
    && (!v.contextIds || Object.entries(v.contextIds).length <= 10 && Object.entries(v.contextIds).every(([key,id]) => /^[a-zA-Z][\w]{0,50}$/.test(key) && typeof id === 'string' && /^\d{1,10}$/.test(id)));
}
