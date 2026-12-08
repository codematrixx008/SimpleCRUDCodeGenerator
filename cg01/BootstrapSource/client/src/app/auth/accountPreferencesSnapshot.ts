import type { BsEnterpriseGridAppearance } from 'my-bs-controls/enterprise-grid';
import {
  DATE_FORMAT_OPTIONS, TIME_FORMAT_OPTIONS, TIME_ZONE_OPTIONS, normalizeDateTimePreferences,
} from '../../framework/state/dateTimePreferences';
import { DEFAULT_NUMERIC_ALIGNMENT, normalizeNumericAlignment } from '../../framework/state/numericPreferences';
import { normalizeUiLanguage } from '../../framework/state/languagePreferences';
import languages from '../i18n/languages.json';

export const GRID_APPEARANCE_KEYS = ['density', 'cellWrap', 'horizontalLines', 'verticalLines', 'verticalAlign'] as const;
export type PreferenceValue = string | boolean;
export type PreferenceChanges = Record<string, PreferenceValue | null>;

export interface PreferencesSnapshot {
  etag: string | null;
  values: Record<string, PreferenceValue>;
  overrides: string[];
}

const optionValues = (options: ReadonlyArray<readonly [string, string]>) => options.map(([value]) => value);
const stringOptions: Readonly<Record<string, readonly string[]>> = {
  'ui.language': Object.keys(languages),
  'format.date': optionValues(DATE_FORMAT_OPTIONS),
  'format.time': optionValues(TIME_FORMAT_OPTIONS),
  'format.timeZone': optionValues(TIME_ZONE_OPTIONS),
  'format.numericAlignment': ['left', 'center', 'right'],
  'grid.density': ['compact', 'normal', 'comfortable'],
  'grid.verticalAlign': ['top', 'middle', 'bottom'],
};
const booleanKeys = ['grid.cellWrap', 'grid.horizontalLines', 'grid.verticalLines'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parsePreferenceETag(value: unknown): string | null {
  return typeof value === 'string' && /^(?:W\/)?"[\x21\x23-\x7e\x80-\xff]+"$/.test(value) ? value : null;
}

export function parsePreferencesSnapshot(input: unknown, etag: string | null, allowLegacyAlignment = false): PreferencesSnapshot | undefined {
  if (!isRecord(input) || !isRecord(input.values) || !Array.isArray(input.overrides) ||
      !input.overrides.every(key => typeof key === 'string')) return undefined;
  const values: PreferencesSnapshot['values'] = {};
  for (const [key, options] of Object.entries(stringOptions)) {
    const value = input.values[key];
    if (key === 'format.numericAlignment' && value === undefined && allowLegacyAlignment) {
      values[key] = DEFAULT_NUMERIC_ALIGNMENT;
    } else {
      if (typeof value !== 'string' || !options.includes(value)) return undefined;
      values[key] = value;
    }
  }
  for (const key of booleanKeys) {
    const value = input.values[key];
    if (typeof value !== 'boolean') return undefined;
    values[key] = value;
  }
  const quietHours = input.values['notification.quietHours'];
  if (typeof quietHours === 'string' && (quietHours === 'off' || validQuietHours(quietHours)))
    values['notification.quietHours'] = quietHours;
  const overrides = [...new Set(input.overrides.filter(key => Object.hasOwn(values, key)))].sort();
  return { etag, values, overrides };
}

export function validQuietHours(value: string): boolean {
  return /^(?:[01]\d|2[0-3]):[0-5]\d-(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) && value.slice(0, 5) !== value.slice(6);
}

export function accountDisplayPreferences({ values }: PreferencesSnapshot) {
  return {
    uiLanguage: normalizeUiLanguage(values['ui.language']),
    dateTime: normalizeDateTimePreferences({
      date: values['format.date'], time: values['format.time'], timeZone: values['format.timeZone'],
    }),
    numericAlignment: normalizeNumericAlignment(values['format.numericAlignment']),
  };
}

export function accountGridAppearance({ values }: PreferencesSnapshot): BsEnterpriseGridAppearance {
  const density = values['grid.density'];
  const verticalAlign = values['grid.verticalAlign'];
  return {
    density: density === 'compact' || density === 'comfortable' ? density : 'normal',
    verticalAlign: verticalAlign === 'middle' || verticalAlign === 'bottom' ? verticalAlign : 'top',
    cellWrap: values['grid.cellWrap'] === true,
    horizontalLines: values['grid.horizontalLines'] !== false,
    verticalLines: values['grid.verticalLines'] !== false,
  };
}
