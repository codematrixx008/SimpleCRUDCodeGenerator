import { configureStore } from '@reduxjs/toolkit';
import { appApi } from '../data/api/appApi';
import { dataContextReducer } from '../data/api/dataContextSlice';
import { DEFAULT_DATA_CONTEXT, type AppDataContext } from '../data/api/contracts';
import { createNavigationSlice } from 'my-bs-controls/navigation/redux';
import { initialAppNavigation } from '../navigation/appNavigation';
import { dataChangesReducer } from './dataChangesSlice';
import { gridViewsReducer } from './gridViewsSlice';
import { DEFAULT_ACCOUNT_DISPLAY_PREFERENCES, preferencesReducer, type AccountDisplayPreferences } from './preferencesSlice';
import { withWorkspaceLocations } from './workspaceNavigationReducer';
import { loadFormPreferences, saveFormPreferences } from './formPreferences';

export const navigationSlice = createNavigationSlice(initialAppNavigation(null));
export const { commitApproved } = navigationSlice.actions;
export function createAppStore(
  recordId: string | null = null,
  context: AppDataContext = DEFAULT_DATA_CONTEXT,
  accountPreferences: AccountDisplayPreferences = DEFAULT_ACCOUNT_DISPLAY_PREFERENCES,
  formStorageKey?: string,
) {
  const initial = initialAppNavigation(recordId);
  const store = configureStore({
    reducer: {
      navigation: withWorkspaceLocations(navigationSlice.reducer),
      gridViews: gridViewsReducer,
      preferences: preferencesReducer,
      dataContext: dataContextReducer,
      dataChanges: dataChangesReducer,
      [appApi.reducerPath]: appApi.reducer,
    },
    middleware: defaults => defaults().concat(appApi.middleware),
    preloadedState: {
      navigation: {
        current: initial,
        lastLocationByScope: {},
        lastChildByParent: { [JSON.stringify(initial.parentId)]: initial.childId },
      },
      preferences: { ...accountPreferences, form: loadFormPreferences(formStorageKey) },
      dataContext: context,
    },
  });
  let previous = store.getState().preferences.form;
  store.subscribe(() => {
    const { form } = store.getState().preferences;
    if (form !== previous) {
      previous = form;
      saveFormPreferences(form, formStorageKey);
    }
  });
  return store;
}
export type AppStore = ReturnType<typeof createAppStore>;
export type RootState = ReturnType<AppStore['getState']>;
export type AppDispatch = AppStore['dispatch'];
