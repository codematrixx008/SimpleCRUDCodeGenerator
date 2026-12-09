/** Read old keys without deleting them; an existing new value always wins. */
const legacyKeys: Record<string, string> = {
  'app-ui-v2': 'ptsoffice-ui-v2',
  'app_choices_v1:catalog': 'smartoffice_poc_appchoices_v1:catalog',
  'app_choices_v1': 'smartoffice_poc_appchoices_v1',
  'app_form_preferences_v1': 'smartoffice_poc_form_preferences_v1',
};
export function readMigratedStorage(key: string): string | null {
  try {
    const existing = localStorage.getItem(key);
    if (existing !== null) return existing;
    if (key.endsWith(':catalog') && localStorage.getItem(key.slice(0, -8)) !== null) return null;
    const legacy = legacyKeys[key];
    if (!legacy) return null;
    const value = localStorage.getItem(legacy);
    if (value === null) return null;
    try {
      localStorage.setItem(key, value);
      if (key === 'app_choices_v1' && localStorage.getItem(key + ':catalog') === null) {
        const version = localStorage.getItem(legacy + ':catalog');
        if (version !== null) localStorage.setItem(key + ':catalog', version);
      }
    } catch { /* A read-only storage still supplies the old in-memory data. */ }
    return value;
  } catch { return null; }
}
