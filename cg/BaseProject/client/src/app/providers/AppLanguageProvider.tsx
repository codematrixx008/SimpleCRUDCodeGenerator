import { useLayoutEffect, useMemo, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { BsMessagesProvider, type BsTranslate } from 'my-bs-controls';
import { useAppSelector } from '../../framework/state/hooks';
import { i18n } from '../i18n/i18n';
import legacyCaptionKeys from '../i18n/legacyCaptionKeys.json';

const legacyKeys: Readonly<Record<string, string>> = legacyCaptionKeys;

export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const language = useAppSelector(state => state.preferences.uiLanguage);
  useLayoutEffect(() => {
    document.documentElement.lang = language;
    void i18n.changeLanguage(language);
  }, [language]);
  const translate = useMemo<BsTranslate>(() => {
    const t = i18n.getFixedT(language);
    return (key, fallback, values, namespace = 'common') => {
      // Grid metadata and older shared-control callers can still supply captions.
      const resolvedKey = namespace === 'common' && Object.hasOwn(legacyKeys, key)
        ? legacyKeys[key]
        : key;
      return t(resolvedKey, {
        ...values,
        ns: namespace,
        defaultValue: fallback,
        ...(namespace === 'grid' ? { fallbackLng: false } : {}),
      });
    };
  }, [language]);
  return <I18nextProvider i18n={i18n}><BsMessagesProvider translate={translate}>{children}</BsMessagesProvider></I18nextProvider>;
}
