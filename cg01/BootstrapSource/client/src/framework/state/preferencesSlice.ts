import { DEFAULT_UI_LANGUAGE, normalizeUiLanguage } from './languagePreferences';
import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import { DEFAULT_FORM_PREFERENCES, normalizeFormPreferences, type FormPreferences } from './formPreferences';
import type { NumericAlignment, TemporalFormats } from 'my-bs-controls';
import { DEFAULT_DATE_TIME_PREFERENCES, normalizeDateTimePreferences } from './dateTimePreferences';

import { DEFAULT_NUMERIC_ALIGNMENT, normalizeNumericAlignment } from './numericPreferences';

export interface AccountDisplayPreferences {
  uiLanguage: string;
  dateTime: TemporalFormats;
  numericAlignment: NumericAlignment;
}

export const DEFAULT_ACCOUNT_DISPLAY_PREFERENCES: AccountDisplayPreferences = {
  uiLanguage: DEFAULT_UI_LANGUAGE,
  dateTime: DEFAULT_DATE_TIME_PREFERENCES,
  numericAlignment: DEFAULT_NUMERIC_ALIGNMENT,
};

const slice = createSlice({
  name: 'preferences',
  initialState: { ...DEFAULT_ACCOUNT_DISPLAY_PREFERENCES, form: DEFAULT_FORM_PREFERENCES },
  reducers: {
    setAccountDisplayPreferences(state, action: PayloadAction<AccountDisplayPreferences>) {
      state.uiLanguage = normalizeUiLanguage(action.payload.uiLanguage);
      state.dateTime = normalizeDateTimePreferences(action.payload.dateTime);
      state.numericAlignment = normalizeNumericAlignment(action.payload.numericAlignment);
    },
    setFormPreferences(state, action: PayloadAction<FormPreferences>) {
      state.form = normalizeFormPreferences(action.payload);
    },
  },
});
export const { setFormPreferences: setFormPreferencesAction, setAccountDisplayPreferences } = slice.actions;
export const preferencesReducer = slice.reducer;
