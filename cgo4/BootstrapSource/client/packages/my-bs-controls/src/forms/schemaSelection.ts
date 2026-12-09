import type { BsSchemaOption } from './SchemaFormDef';
type Translate = (key: string, fallback: string) => string;
/** Presentation-only conversion; model adapters remain the sole owner of stored types. */
export function resolveSchemaStaticOptions(options: readonly (string | BsSchemaOption)[], t: Translate) {
  return options.map(item => typeof item === 'string' ? { value: item, label: item } : {
    value: String(item.Value), label: item.LabelKey ? t(item.LabelKey, item.Label ?? String(item.Value)) : item.Label ?? String(item.Value), disabled: item.Disabled
  });
}
export function resolveSelectionPlaceholder(explicit: string | undefined, schema: { Placeholder?: string; PlaceholderKey?: string }, defaults: { selectionPlaceholder: string; selectionPlaceholderKey: string }, t: Translate) {
  if (explicit !== undefined) return explicit;
  if (schema.PlaceholderKey) return t(schema.PlaceholderKey, schema.Placeholder ?? defaults.selectionPlaceholder);
  if (schema.Placeholder !== undefined) return schema.Placeholder;
  return defaults.selectionPlaceholderKey ? t(defaults.selectionPlaceholderKey, defaults.selectionPlaceholder) : defaults.selectionPlaceholder;
}
