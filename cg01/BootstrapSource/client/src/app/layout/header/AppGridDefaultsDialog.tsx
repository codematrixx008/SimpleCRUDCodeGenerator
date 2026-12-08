import { useState } from 'react';
import { useBsMessages } from 'my-bs-controls';
import { BS_GRID_APPEARANCE_DEFAULTS, BsGridSettingsDialog, getBsGlobalGridAppearance } from 'my-bs-controls/enterprise-grid';
import { useAccountPreferences } from '../../auth/AccountPreferencesProvider';
import { GRID_APPEARANCE_KEYS } from '../../auth/accountPreferencesSnapshot';

export function AppGridDefaultsDialog({ onClose }: { onClose: () => void }) {
  const text = useBsMessages();
  const preferences = useAccountPreferences();
  const [openingAppearance] = useState(() => getBsGlobalGridAppearance() ?? BS_GRID_APPEARANCE_DEFAULTS);

  return (
    <BsGridSettingsDialog
      scope="application"
      title={text('Application', 'Application')}
      onClose={onClose}
      onApply={next => preferences.update(Object.fromEntries(GRID_APPEARANCE_KEYS
        .filter(key => !Object.is(next[key], openingAppearance[key]))
        .map(key => [`grid.${key}`, next[key] ?? null])))}
      onReset={() => preferences.update(Object.fromEntries(GRID_APPEARANCE_KEYS.map(key => [`grid.${key}`, null])))}
    />
  );
}
