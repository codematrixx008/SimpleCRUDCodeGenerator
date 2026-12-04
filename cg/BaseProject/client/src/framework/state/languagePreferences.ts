import languages from '../../app/i18n/languages.json';

export type UiLanguage = keyof typeof languages;
export const DEFAULT_UI_LANGUAGE: UiLanguage = 'en';

export function normalizeUiLanguage(value: unknown): UiLanguage {
  return typeof value === 'string' && Object.hasOwn(languages, value)
    ? value as UiLanguage
    : DEFAULT_UI_LANGUAGE;
}
