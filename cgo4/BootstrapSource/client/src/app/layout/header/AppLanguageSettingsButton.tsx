import { BsButtonControl } from 'my-bs-controls';
import { Check, Globe } from 'lucide-react';
import { useBsMessages } from 'my-bs-controls';
import { useAppSelector } from '../../../framework/state/hooks';
import { useAccountPreferences } from '../../auth/AccountPreferencesProvider';
import languages from '../../i18n/languages.json';
import { AppNavbarPopup, type AppNavbarPopupState } from './AppNavbarPopup';

export function AppLanguageSettingsButton({ open, onToggle, onClose }: AppNavbarPopupState) {
  const language = useAppSelector(state => state.preferences.uiLanguage);
  const preferences = useAccountPreferences();
  const text = useBsMessages();
  const label = text('Language', 'Language');
  const hasOverride = preferences.overrides.includes('ui.language');
  const options = [
    { code: '', label: text('DefaultLanguageOption', 'Application default'), selected: !hasOverride },
    ...Object.entries(languages).map(([code, name]) => ({
      code, label: name, selected: hasOverride && language === code,
    })),
  ];

  return (
    <AppNavbarPopup
      label={label}
      open={open}
      onToggle={onToggle}
      onClose={onClose}
      triggerClassName="app-navbar-language"
      trigger={
        <>
          <Globe size={18} aria-hidden="true" />
          <span>{language.toUpperCase()}</span>
        </>
      }
      width={234}
    >
      <div className="app-navbar-card-heading">
        <h2>{label}</h2>
      </div>
      {options.map(option => (
        <BsButtonControl variant="secondary"
          type="button"
          className="app-navbar-card-action"
          key={option.code}
          aria-pressed={option.selected}
          lang={option.code || undefined}
          onClick={() => {
            if (!option.selected) preferences.update({ 'ui.language': option.code || null });
            onClose();
          }}
        >
          <span>{option.label}</span>
          {option.selected && <Check size={16} aria-hidden="true" />}
        </BsButtonControl>
      ))}
    </AppNavbarPopup>
  );
}
