import type { AppColumn } from '../models/AppColumn';
import { hydrateSqlColumnProperties } from './sqlColumnProperties';

export const extensionKeys = [
  'valueAdapterKey',
  'placeholder',
  'placeholderKey',
  'helpText',
  'helpTextKey',
  'min',
  'max',
  'step',
  'isDisabled',
  'clearable',
  'searchable',
  'creatable',
  'optionLoadingMode',
  'optionSearchMode',
  'optionColumnsJson',
  'optionDependsOnJson',
  'optionsJson',
  'formatJson',
  'controlSettingsJson',
  'validationSettingsJson',
] as const;
export type ExtensionKey = typeof extensionKeys[number];
export function emptyExtendedProperties(): Pick<AppColumn, ExtensionKey> {
  return Object.fromEntries(extensionKeys.map(key => [key, null])) as Pick<AppColumn, ExtensionKey>;
}
export function hydrateColumnProperties(row: AppColumn, initial: AppColumn[]): AppColumn {
  const legacy = row as AppColumn & { choiceGroup?: unknown };
  if (legacy.choiceGroup != null) throw new Error('This draft contains retired string ChoiceGroup metadata. Its saved content is retained; review the binding against the numeric group catalog.');
  const { choiceGroup: _retired, ...current } = legacy;
  row = current;
  const fresh = initial.find(item => item.columnId === row.columnId);
  const missing = Object.fromEntries(extensionKeys.filter(key => !(key in row)).map(key => [key, fresh?.[key] ?? null]));
  return hydrateSqlColumnProperties({ ...row, ...missing }, initial);
}
export type ColumnTab = 'General' | 'Control Properties' | 'Data Source' | 'Formatting' | 'Validation';
export function columnTabs(column: AppColumn): ColumnTab[] {
  const type = column.controlType ?? '';
  const tabs: ColumnTab[] = ['General'];
  if (type) tabs.push('Control Properties');
  if (['DRP', 'CMB', 'LKP', 'MCB', 'RAD'].includes(type)) tabs.push('Data Source');
  if (['TXT', 'NUM', 'DEC', 'SPN', 'CUR', 'PCT', 'DAT', 'TIM', 'DTM', 'TEL', 'DRP', 'CMB', 'LKP', 'MCB', 'RAD'].includes(type) || column.valueKind || column.valueAdapterKey || column.formatJson) tabs.push('Formatting');
  tabs.push('Validation');
  return tabs;
}
export function readObject(raw?: string | null): Record<string, unknown> {
  const value: unknown = raw == null ? {} : JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid object settings.');
  return value as Record<string, unknown>;
}
export function readArray(raw?: string | null): unknown[] {
  const value: unknown = raw == null ? [] : JSON.parse(raw);
  if (!Array.isArray(value)) throw new Error('Invalid list settings.');
  return value;
}
export function patchObject(raw: string | null | undefined, key: string, value: unknown): string | null {
  const result = readObject(raw);
  if (value === undefined) delete result[key];
  else Object.defineProperty(result, key, { value, enumerable: true, configurable: true, writable: true });
  return Object.keys(result).length ? JSON.stringify(result) : null;
}
export function humanLabel(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[._-]+/g, ' ').replace(/^./, x => x.toUpperCase());
}
