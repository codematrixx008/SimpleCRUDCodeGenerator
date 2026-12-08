import { employeeEnvironment } from '../config/runtimeEnv';
import { accountFetch } from '../../framework/userContext/accountSession';
import { responseFailure, apiFailureError } from '../../framework/data/api/apiFailure';
import {
  parsePreferenceETag, parsePreferencesSnapshot, type PreferenceChanges, type PreferencesSnapshot,
} from './accountPreferencesSnapshot';

const ACCOUNT_HEADER = 'X-Preference-Account';
export const PREFERENCE_ACCOUNT_CHANGED = 'PREFERENCE_ACCOUNT_CHANGED';

function verifyResponseAccount(response: Response, userId: number): void {
  if ((response.ok || response.status === 304) && response.headers.get(ACCOUNT_HEADER) !== String(userId)) {
    throw apiFailureError({
      category: 'http', status: 409, code: PREFERENCE_ACCOUNT_CHANGED,
      message: 'The preference account has changed.',
    });
  }
}

const url = `${employeeEnvironment.employeeGridApiUrl}/account/preferences`;

async function snapshotFrom(response: Response): Promise<PreferencesSnapshot> {
  const body: unknown = await response.json().catch(() => null);
  if (!response.ok) throw apiFailureError(await responseFailure(response, body));
  const snapshot = parsePreferencesSnapshot(body, parsePreferenceETag(response.headers.get('ETag')), true);
  if (!snapshot) throw Error('Invalid account preference snapshot.');
  return snapshot;
}

/** Null represents a body-free 304 for the version supplied by the caller. */
export async function readAccountPreferences(userId: number, etag: string | null, signal: AbortSignal): Promise<PreferencesSnapshot | null> {
  const response = await accountFetch(url, {
    signal, cache: 'no-store', headers: { [ACCOUNT_HEADER]: String(userId), ...(etag ? { 'If-None-Match': etag } : {}) },
  });
  verifyResponseAccount(response, userId);
  return response.status === 304 ? null : snapshotFrom(response);
}

export async function updateAccountPreferences(userId: number, changes: PreferenceChanges, signal: AbortSignal): Promise<PreferencesSnapshot> {
  const response = await accountFetch(url, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', [ACCOUNT_HEADER]: String(userId) },
    body: JSON.stringify(changes),
    signal,
  });
  verifyResponseAccount(response, userId);
  return snapshotFrom(response);
}
