import { parsePreferenceETag, parsePreferencesSnapshot, type PreferencesSnapshot } from './accountPreferencesSnapshot';

// Version 1 snapshots predate the server identity assertion; do not trust them after upgrade.
const CACHE_FORMAT = 2;

export function accountPreferencesCacheKey(apiBase: string, scope: string, userId: number): string {
  const instance = encodeURIComponent(JSON.stringify([apiBase, scope]));
  return `ptsOffice.employee.preferences.${instance}.${userId}`;
}

export function readAccountPreferencesCache(key: string): PreferencesSnapshot | undefined {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return undefined;
    const payload = JSON.parse(raw);
    if (payload?.cacheFormat !== CACHE_FORMAT || payload.scope !== key) return undefined;
    const etag = parsePreferenceETag(payload.etag);
    return etag ? parsePreferencesSnapshot(payload, etag) : undefined;
  } catch {
    return undefined;
  }
}

export function clearAccountPreferencesCache(key: string): void {
  try { localStorage.removeItem(key); }
  catch { /* Browser storage can be unavailable. */ }
}

export function writeAccountPreferencesCache(key: string, snapshot: PreferencesSnapshot): void {
  if (!snapshot.etag || readAccountPreferencesCache(key)?.etag === snapshot.etag) return;
  try {
    localStorage.setItem(key, JSON.stringify({ cacheFormat: CACHE_FORMAT, scope: key, ...snapshot }));
  } catch {
    // The provider keeps the current snapshot when storage is unavailable.
  }
}
