import { createAppStore } from '../../framework/state/store';
import { getAccountUserId } from '../../framework/userContext/accountSession';
import type { AccountDisplayPreferences } from '../../framework/state/preferencesSlice';
import { readAppEnvironment } from './environment';
import { formPreferencesStorageKey } from '../../framework/state/formPreferences';

/** Standard modules have no legacy Employee initial record. */
export function bootstrapAppStore(preferences?: AccountDisplayPreferences, userId = getAccountUserId()) {
  const environment = readAppEnvironment();
  return createAppStore(
    null,
    { ...environment, scopeKey: `${environment.scopeKey}:${userId}` },
    preferences,
    formPreferencesStorageKey(environment.baseUrl, environment.scopeKey, userId),
  );
}
