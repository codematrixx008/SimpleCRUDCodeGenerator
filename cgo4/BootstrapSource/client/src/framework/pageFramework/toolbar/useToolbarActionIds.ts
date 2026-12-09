import { useEffect, useState } from 'react';
import { applicationApiUrl } from '../../../app/config/runtimeEnv';
import { getAccountSessionRevision, getAccountUserId } from '../../userContext/accountSession';
import { useAppSelector } from '../../state/hooks';
import { normalizeApiFailure } from '../../data/api/apiFailure';
import { fetchToolbarOverrides } from './toolbarActionSource';
import { applyToolbarOverrides, type ToolbarVisibilityOverride } from './toolbarVisibility';

interface LoadedToolbar { scope: string; overrides: ToolbarVisibilityOverride[]; denied?: boolean }

/** Page and Section share the same sparse override lifecycle. */
export function useToolbarActionIds(childTabId: string | number | undefined, configuredIds: readonly number[] | undefined, sectionId?: string): readonly number[] | undefined {
  const [loaded, setLoaded] = useState<LoadedToolbar | null>(null);
  const dataScope = useAppSelector(state => state.dataContext.scopeKey);
  const revision = getAccountSessionRevision();
  const userId = getAccountUserId();
  const scope = JSON.stringify([revision, userId, dataScope, childTabId, sectionId]);
  const managed = configuredIds !== undefined && typeof childTabId === 'number' && childTabId > 0;
  useEffect(() => {
    if (!managed || typeof childTabId !== 'number') return;
    const controller = new AbortController();
    const current = () => !controller.signal.aborted && revision === getAccountSessionRevision() && userId === getAccountUserId();
    void fetchToolbarOverrides(applicationApiUrl, childTabId, controller.signal, sectionId)
      .then(overrides => { if (current()) setLoaded({ scope, overrides }); })
      .catch(error => {
        if (!current()) return;
        const failure = normalizeApiFailure(error);
        if (failure.category === 'cancelled') return;
        if ([401, 403, 423].includes(failure.status ?? 0)) {
          setLoaded({ scope, overrides: [], denied: true });
          return;
        }
        console.warn(`Toolbar override unavailable for ${childTabId}/${sectionId ?? ''}.`, failure);
      });
    return () => controller.abort();
  }, [managed, childTabId, sectionId, scope, revision, userId]);
  if (!managed || loaded?.scope !== scope) return configuredIds;
  if (loaded.denied) return [];
  return applyToolbarOverrides(configuredIds, loaded.overrides);
}
