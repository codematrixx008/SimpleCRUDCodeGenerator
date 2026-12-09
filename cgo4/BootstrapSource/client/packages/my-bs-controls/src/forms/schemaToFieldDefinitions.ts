import { rule, type BsRuleInput } from '../validation/core/validation.types';
import type { EntityFieldDefinition } from '../page-framework/entity/useBsEntityFormSession';
import type { SchemaFormFieldInput } from './SchemaFormDef';
import { normalizeSchemaFormField } from './normalizeSchemaFormField';

/**
 * Pure, DOM-independent projection into the EXISTING Bs validator contract.
 * Extra rules are reserved for business constraints that cannot be expressed by
 * simple schema properties. Do not repeat required/length/min/max/integer here.
 */
export function schemaToFieldDefinitions<TModel extends object>(
  schema: readonly SchemaFormFieldInput<TModel>[],
  advancedRules?: Readonly<Partial<Record<Extract<keyof TModel, string>, readonly BsRuleInput[]>>>,
): EntityFieldDefinition[] {
  const names = new Set<string>();
  return schema.map(input => {
    const item = normalizeSchemaFormField(input);
    const name = item.ColumnName;
    if (names.has(name)) throw new Error(`Duplicate SchemaFormDef ColumnName: ${name}`);
    names.add(name);
    const number = item.ComponentType === 'Number' || item.ComponentType === 'CurrencyTextbox';
    const richtext = item.ComponentType === 'RichTextEditor';
    const text = richtext || item.ComponentType === 'Textbox' || item.ComponentType === 'Textarea'
      || item.ComponentType === 'Dropdown' || item.ComponentType === 'Combobox';
    if (item.Length !== undefined && (!text || !Number.isInteger(item.Length) || item.Length < 0))
      throw new Error(`Invalid text Length for ${name}`);
    if ((item.Min !== undefined || item.Max !== undefined || item.Precision !== undefined || item.Step !== undefined) && !number)
      throw new Error(`Numeric metadata on non-numeric field ${name}`);
    if (number && ((item.Min !== undefined && !Number.isFinite(item.Min))
      || (item.Max !== undefined && !Number.isFinite(item.Max))
      || (item.Min !== undefined && item.Max !== undefined && item.Min > item.Max)
      || (item.Precision !== undefined && (!Number.isInteger(item.Precision) || item.Precision < 0))
      || (item.Step !== undefined && (!Number.isFinite(item.Step) || item.Step <= 0))))
      throw new Error(`Invalid numeric limits for ${name}`);
    if (item.IsRequired && item.ComponentType === 'Checkbox')
      throw new Error(`Checkbox ${name} requires an explicit consent policy; IsRequired is not mustBeTrue by default`);
    const kind: EntityFieldDefinition['kind'] = number ? 'number'
      : item.ComponentType === 'File' ? 'file'
      : richtext ? 'richtext'
      : item.ValueKind === 'instant' || item.ValueKind === 'localDateTime' ? 'datetime'
      : item.ComponentType === 'DateRangePicker' ? 'dateRange'
      : item.ValueKind === 'date' || item.ComponentType === 'DatePicker' ? 'date'
      : item.ComponentType === 'Checkbox' ? 'checkbox'
      : item.ComponentType === 'Dropdown' || item.ComponentType === 'Combobox' || item.ComponentType === 'Lookup' ? 'selection' : 'text';
    const validation = [...(advancedRules?.[name] ?? [])];
    if (item.ControlType === 'JSE' && !validation.some(entry => entry.rule === 'jsonObjectOrArray'))
      validation.push(rule('jsonObjectOrArray'));
    if (item.ValueKind === 'phone') validation.push(rule('phone'));
    if (item.ValueKind === 'time') validation.push(rule('validTime'));
    if (item.ExactNumber?.kind === 'bigint') validation.push(rule('signedBigInt64'));
    if (item.ExactNumber?.kind === 'decimal') validation.push(rule('exactDecimal', { scale: item.ExactNumber.scale }));
    return {
      field: name,
      fieldName: name,
      label: item.ColumnHeader,
      kind,
      ...(item.InputType === undefined ? {} : { type: item.InputType }),
      ...(kind === 'datetime' ? { valueKind: item.ValueKind as 'instant' | 'localDateTime' } : {}),
      required: item.IsRequired === true,
      ...(text && item.Length !== undefined ? {maxLength: item.Length} : {}),
      ...(number && item.Min !== undefined ? {min: item.Min} : {}),
      ...(number && item.Max !== undefined ? {max: item.Max} : {}),
      ...(number && item.Precision !== undefined ? {precision: item.Precision} : {}),
      ...(kind === 'file' && item.Accept !== undefined ? { accept: item.Accept } : {}),
      ...(kind === 'file' && item.MaxSizeBytes !== undefined ? { maxSizeBytes: item.MaxSizeBytes } : {}),
      ...(validation.length ? { validation } : {}),
    };
  });
}
