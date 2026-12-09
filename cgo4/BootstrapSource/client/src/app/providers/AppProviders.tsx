import '../config/initializeFramework';
import { AppLanguageProvider } from './AppLanguageProvider';
import { bootstrapAppStore } from '../config/bootstrap';
import { AppChoicesProvider } from '../../framework/dropdowns/choices/AppChoicesProvider';
import { useState, type ReactNode } from 'react';
import { FrameworkStoreProvider } from '../../framework/state/FrameworkStoreProvider';
import { applicationSelectionBindings } from '../../framework/dropdowns/dropdownOptions/selectionBindings';
import { BsToastProvider, BsControlProvider, BsEntityLookupProvider, BsConfigProvider, BsPageRuntimeProvider as PageRuntimeProvider } from 'my-bs-controls';
import { useAppSelector } from '../../framework/state/hooks';
import { AccountPreferencesProvider } from '../auth/AccountPreferencesProvider';
import { accountPreferencesCacheKey, readAccountPreferencesCache } from '../auth/accountPreferencesCache';
import { accountDisplayPreferences } from '../auth/accountPreferencesSnapshot';
import { readAppEnvironment } from '../config/environment';
import type { Account } from '../auth/AuthProvider';
import { DropdownOptionsProvider } from '../../framework/dropdowns/dropdownOptions/DropdownOptionsProvider';
import { FrameworkDataProvider } from '../../framework/data/FrameworkDataProvider';

/** Provider order matters: data reads the store; pending writes use page runtime. */
export function AppProviders({ children, account }: { children: ReactNode; account: Account | null }) {
  const [initial] = useState(() => {
    if (!account) return undefined;
    const environment = readAppEnvironment();
    const cacheKey = accountPreferencesCacheKey(environment.baseUrl, environment.scopeKey, account.userId);
    const snapshot = readAccountPreferencesCache(cacheKey);
    return { cacheKey, snapshot, display: snapshot && accountDisplayPreferences(snapshot) };
  });
  return (
    <FrameworkStoreProvider createStore={() => bootstrapAppStore(initial?.display, account?.userId ?? 0)}>
      <AppLanguageProvider><BsToastProvider><AppFormatSettings>
        <PageRuntimeProvider retainDrafts>
          {account && initial ? <AccountPreferencesProvider userId={account.userId} cacheKey={initial.cacheKey} initial={initial.snapshot}>
            <FrameworkDataProvider><AppChoicesProvider key={account.userId}><AccountOptionsScope>{children}</AccountOptionsScope></AppChoicesProvider></FrameworkDataProvider>
          </AccountPreferencesProvider> : children}
        </PageRuntimeProvider>
      </AppFormatSettings></BsToastProvider></AppLanguageProvider>
    </FrameworkStoreProvider>
  );
}

function AppFormatSettings({ children }: { children: ReactNode }) {
  const formats = useAppSelector(state => state.preferences.dateTime);
  const numericAlignment = useAppSelector(state => state.preferences.numericAlignment);
  return <BsConfigProvider temporalFormats={formats} numericAlignment={numericAlignment}>{children}</BsConfigProvider>;
}

const emptyLookupDefinitions = {};

function AccountOptionsScope({ children }: { children: ReactNode }) {
  const language = useAppSelector(state => state.preferences.uiLanguage);
  const context = useAppSelector(state => state.dataContext);
  return <DropdownOptionsProvider scope={JSON.stringify([language, context.baseUrl, context.scopeKey])}><BsControlProvider defaults={{ layout: 'horizontal', selectionBindings: applicationSelectionBindings }}><BsEntityLookupProvider definitions={emptyLookupDefinitions}>{children}</BsEntityLookupProvider></BsControlProvider></DropdownOptionsProvider>;
}
