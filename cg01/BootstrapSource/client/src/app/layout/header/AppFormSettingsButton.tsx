import { BsFormSettingsButton } from 'my-bs-controls';
import { DEFAULT_FORM_PREFERENCES, type FormPreferences } from '../../../framework/state/formPreferences';
export function AppFormSettingsButton(props: { preferences: FormPreferences; onChange: (next: FormPreferences) => void }) {
  return <BsFormSettingsButton {...props} className="topbar-popover-parent" triggerClassName="top-action" defaults={DEFAULT_FORM_PREFERENCES} persistenceHint="Saved in this browser. Existing profile and modal layouts remain different until you select an override." />;
}
