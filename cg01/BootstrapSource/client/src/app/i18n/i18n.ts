import { createInstance, type Resource } from 'i18next';
import { initReactI18next } from 'react-i18next';
import languages from './languages.json';

const catalogs = import.meta.glob<Record<string, string>>('./locales/*/*.json', { import: 'default', eager: true });
const resources: Resource = {};
for (const [path, catalog] of Object.entries(catalogs)) {
  const [, language, namespace] = /^\.\/locales\/([^/]+)\/([^/]+)\.json$/.exec(path) ?? [];
  if (!language || !namespace || !Object.hasOwn(languages, language)) continue;
  (resources[language] ??= {})[namespace] = catalog;
}

export const i18n = createInstance();
void i18n.use(initReactI18next).init({
  resources,
  lng: 'en',
  fallbackLng: 'en',
  supportedLngs: Object.keys(languages),
  ns: ['common', 'employees', 'grid', 'choices', 'validation'],
  defaultNS: 'common',
  keySeparator: false,
  nsSeparator: false,
  initImmediate: false,
  interpolation: { escapeValue: false },
  react: { useSuspense: false },
});
