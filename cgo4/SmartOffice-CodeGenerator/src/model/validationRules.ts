import { hydrateColumnProperties } from './columnProperties';
import type { AppColumn } from '../models/AppColumn';
import type { ValidationRule, ValidatorDefinition } from '../models/Validation';

export function validationValueType(column: AppColumn): string {
  if (column.controlType === 'MCB') return 'collection';
  if (column.valueKind === 'bigint') return 'string'; // Preserve exact integer strings.
  if (['integer', 'decimal', 'float', 'percent', 'currency'].includes(column.valueKind ?? '') ||
    ['integer', 'decimal', 'float'].includes(column.dataType)) return 'number';
  if (['day', 'date', 'instant', 'localDateTime'].includes(column.valueKind ?? '') ||
    ['date', 'datetime'].includes(column.dataType)) return 'date';
  if (column.valueKind === 'boolean' || column.dataType === 'boolean') return 'boolean';
  return 'string';
}

export function isCompatible(column: AppColumn, validator: ValidatorDefinition): boolean {
  return validator.valueTypes.includes('any') || validator.valueTypes.includes(validationValueType(column));
}

export function hasCanonicalLength(column: AppColumn): boolean {
  return column.dataType === 'text' && validationValueType(column) === 'string';
}

function parseSettings(raw?: string | null): Record<string, unknown> {
  const settings: unknown = raw ? JSON.parse(raw) : {};
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new Error('Invalid validation settings.');
  return settings as Record<string, unknown>;
}

export function readRules(column: AppColumn): ValidationRule[] {
  const rules = parseSettings(column.validationSettingsJson).Rules;
  if (rules === undefined) return [];
  if (!Array.isArray(rules) || rules.some((rule) => !rule || typeof rule.ValidationId !== 'string' || typeof rule.Enabled !== 'boolean' || !rule.Parameters || typeof rule.Parameters !== 'object' || Array.isArray(rule.Parameters) || typeof rule.MessageKey !== 'string')) {
    throw new Error('Invalid validation rules.');
  }
  if (new Set(rules.map((rule) => rule.ValidationId)).size !== rules.length) throw new Error('Duplicate validation rules.');
  if (rules.some((rule) => rule.ValidationId === 'required' || (hasCanonicalLength(column) && rule.ValidationId === 'maxLength'))) throw new Error('Conflicting stored validation rules.');
  return rules as ValidationRule[];
}

export function visibleRules(column: AppColumn): ValidationRule[] {
  return [
    ...(column.isRequired ? [{ ValidationId: 'required', Enabled: true, Parameters: {}, MessageKey: 'validation.required' }] : []),
    ...(hasCanonicalLength(column) && column.length !== null ? [{ ValidationId: 'maxLength', Enabled: true, Parameters: { max: column.length }, MessageKey: 'validation.maxLength' }] : []),
    ...readRules(column),
  ];
}

export function patchRules(column: AppColumn, rules: ValidationRule[]): Partial<AppColumn> {
  const required = rules.find((rule) => rule.ValidationId === 'required');
  const maxLength = rules.find((rule) => rule.ValidationId === 'maxLength');
  const extras = rules.filter((rule) => rule.ValidationId !== 'required' && !(hasCanonicalLength(column) && rule.ValidationId === 'maxLength'));
  const patch: Partial<AppColumn> = {};
  const nextRequired = required?.Enabled === true;
  if (nextRequired !== (column.isRequired === true)) patch.isRequired = nextRequired;
  if (hasCanonicalLength(column)) {
    const max = maxLength?.Parameters.max;
    const next = maxLength?.Enabled && typeof max === 'number' ? max : null;
    if (next !== column.length) patch.length = next;
  }
  if (JSON.stringify(extras) !== JSON.stringify(readRules(column))) {
    const settings = parseSettings(column.validationSettingsJson);
    settings.Rules = extras;
    patch.validationSettingsJson = JSON.stringify(settings);
  }
  return patch;
}

export function createRule(definition: ValidatorDefinition): ValidationRule {
  return {
    ValidationId: definition.validationId,
    Enabled: true,
    Parameters: {},
    MessageKey: definition.messageKey,
  };
}

/** Older drafts have no validation snapshot. Keep their edits and acquire only the new property. */
export function upgradeColumnDraft(snapshot: { original: AppColumn[]; value: AppColumn[] }, initial: AppColumn[]) {
  const upgrade = (row: AppColumn): AppColumn => 'validationSettingsJson' in row ? row : {
    ...row,
    validationSettingsJson: initial.find((item) => item.columnId === row.columnId)?.validationSettingsJson ?? null,
  };
  return { original: snapshot.original.map(row => hydrateColumnProperties(upgrade(row), initial)).sort((a,b)=>a.columnId-b.columnId), value: snapshot.value.map(row => hydrateColumnProperties(upgrade(row), initial)).sort((a,b)=>a.columnId-b.columnId) };
}
