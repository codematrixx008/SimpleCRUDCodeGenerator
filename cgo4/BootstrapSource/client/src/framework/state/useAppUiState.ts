import { readNavigationPreference, writeNavigationPreference } from '../navigation/accountNavigationStorage';
import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { useAppDispatch, useAppSelector, useAppStore } from './hooks';
import { setFormPreferencesAction } from './preferencesSlice';
import type { FormPreferences } from './formPreferences';
import { useBsNotify } from 'my-bs-controls';

/** Visible application preferences only. Record drafts/search belong to their modules. */
export function useAppUiState() {
  const dispatch = useAppDispatch();
  const store = useAppStore();
  const formPreferences = useAppSelector((state) => state.preferences.form);
  const setFormPreferences: Dispatch<SetStateAction<FormPreferences>> = (value) => {
    const previous = store.getState().preferences.form;
    dispatch(setFormPreferencesAction(typeof value === 'function' ? value(previous) : value));
  };
  const [sidebarExpanded, setSidebarExpanded] = useState(() => readNavigationPreference('sidebar', (value): value is boolean => typeof value === 'boolean', false));
  useEffect(() => writeNavigationPreference('sidebar', sidebarExpanded), [sidebarExpanded]);
  const [noticeDismissed, setNoticeDismissed] = useState(true);
  const notify = useBsNotify();
  return {
    formPreferences,
    setFormPreferences,
    sidebarExpanded,
    setSidebarExpanded,
    noticeDismissed,
    setNoticeDismissed,
    notify,
  };
}
