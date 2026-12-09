/** Account-scoped appearance; existing uses the horizontal application baseline. */
export function formPreferencesStorageKey(apiBase: string, scopeKey: string, userId: number): string | undefined {
  if (!Number.isSafeInteger(userId) || userId <= 0) return undefined;
  return `pts.form.v2:${encodeURIComponent(JSON.stringify([apiBase, scopeKey, userId]))}`;
}
export type FormLayoutPreference = 'existing' | 'horizontal' | 'vertical';
export type FormSizePreference = 'existing' | 'xs' | 'sm' | 'md' | 'lg';
export type LabelWidthPreference = 'existing' | 2 | 3 | 4 | 5 | 6;
export interface FormPreferences {
  layout: FormLayoutPreference;
  controlSize: FormSizePreference;
  labelCol: LabelWidthPreference;
  /** Controls only visibility of field-level error text, never validation itself. */
  showErrorMessages: boolean;
}
export const DEFAULT_FORM_PREFERENCES: FormPreferences = {
  layout: 'existing', controlSize: 'existing', labelCol: 'existing', showErrorMessages: false,
};
export function normalizeFormPreferences(value: unknown): FormPreferences {
  const item = (typeof value === 'object' && value !== null ? value : {}) as Record<string, unknown>;
  const layout: FormLayoutPreference = item.layout === 'horizontal' || item.layout === 'vertical' ? item.layout : 'existing';
  const controlSize: FormSizePreference = typeof item.controlSize === 'string' && ['xs', 'sm', 'md', 'lg'].includes(item.controlSize) ? item.controlSize as FormSizePreference : 'existing';
  const labelCol: LabelWidthPreference = typeof item.labelCol === 'number' && [2, 3, 4, 5, 6].includes(item.labelCol)
    ? item.labelCol as LabelWidthPreference : 'existing';
  // Older saved preferences did not include this key; default to compact, border-only validation.
  const showErrorMessages = typeof item.showErrorMessages === 'boolean' ? item.showErrorMessages : DEFAULT_FORM_PREFERENCES.showErrorMessages;
  return { layout, controlSize, labelCol, showErrorMessages };
}
export function loadFormPreferences(key?: string): FormPreferences {
  if (!key) return { ...DEFAULT_FORM_PREFERENCES };
  try {
    const raw = localStorage.getItem(key);
    return raw ? normalizeFormPreferences(JSON.parse(raw) as unknown) : { ...DEFAULT_FORM_PREFERENCES };
  } catch { return { ...DEFAULT_FORM_PREFERENCES }; }
}
export function saveFormPreferences(preferences: FormPreferences, key?: string): void {
  if (!key) return;
  try { localStorage.setItem(key, JSON.stringify(preferences)); }
  catch { /* UI remains usable when browser storage is blocked. */ }
}

/** Presentation only; values and validation remain in their existing scopes. */
export function resolveFormControlDefaults(preferences: FormPreferences) {
  return { layout: preferences.layout === 'vertical' ? 'vertical' as const : 'horizontal' as const,
    ...(preferences.controlSize === 'existing' ? {} : { size: preferences.controlSize }),
    showErrorMessages: preferences.showErrorMessages };
}
