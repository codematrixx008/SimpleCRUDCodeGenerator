import { canonicalSelectionAlias, getBsControlTypeDefinition } from '../components/controls/shared/BsControlType';
import type { SchemaFormDef, SchemaFormFieldInput } from './SchemaFormDef';

export function normalizeSchemaFormField<TModel extends object>(
  field: SchemaFormFieldInput<TModel>,
): SchemaFormDef<TModel> {
  if (field.ChoiceGroupId !== undefined && (!Number.isInteger(field.ChoiceGroupId) || field.ChoiceGroupId <= 0 || field.ChoiceGroupId > 2147483647))
    throw new Error(`Invalid choice group ID for "${field.ColumnName}".`);
  const sources = [field.Options !== undefined, Boolean(field.SourceKey), Boolean(field.ChoiceGroupId)].filter(Boolean).length;
  if (sources > 1) throw new Error(`Conflicting option sources for "${field.ColumnName}".`);
  const selection = field.ControlType === undefined ? field.ComponentType : canonicalSelectionAlias(field.ControlType);
  if (field.SourceKey && !['DRP', 'CMB', 'LKP', 'TZP', 'Dropdown', 'Combobox', 'Lookup'].includes(selection ?? ''))
    throw new Error(`Entity options require a supported selection control for "${field.ColumnName}".`);
  if (field.ChoiceGroupId && !['DRP', 'CMB', 'Dropdown', 'Combobox'].includes(selection ?? ''))
    throw new Error(`AppChoices requires a dropdown or combobox for "${field.ColumnName}".`);
  if ((field.ColumnId !== undefined && field.TableId === undefined) ||
      field.ColumnId !== undefined && (!Number.isSafeInteger(field.ColumnId) || field.ColumnId <= 0) ||
      field.TableId !== undefined && (!Number.isSafeInteger(field.TableId) || field.TableId <= 0) ||
      field.IsVirtual && field.ColumnId !== undefined)
    throw new Error(`Invalid metadata identity for "${field.ColumnName}".`);
  if (field.Options) {
    const values = new Set<string>();
    for (const item of field.Options) {
      const value = typeof item === 'string' ? item : item.Value;
      if ((typeof value !== 'string' && (typeof value !== 'number' || !Number.isFinite(value))) || values.has(String(value)))
        throw new Error(`Invalid or duplicate static option for "${field.ColumnName}".`);
      values.add(String(value));
    }
  }
  if (field.ControlType === undefined) return field;

  const definition = getBsControlTypeDefinition(field.ControlType, field.ColumnName);
  const exactNumber = field.ExactNumber && definition.families.includes('exact-number');
  // Exact numeric strings use the existing exact validators, with Textbox metadata.
  const componentType = exactNumber ? 'Textbox' : definition.componentType;
  if (field.ComponentType !== undefined && field.ComponentType !== componentType) {
    throw new Error(`ControlType "${field.ControlType}" conflicts with ComponentType "${field.ComponentType}" for "${field.ColumnName}".`);
  }
  if (definition.inputType && field.InputType !== undefined && field.InputType !== definition.inputType) {
    throw new Error(`ControlType "${field.ControlType}" conflicts with InputType "${field.InputType}" for "${field.ColumnName}".`);
  }
  if (field.ValueKind !== undefined && definition.families.some(family => family === 'date' || family === 'time' || family === 'datetime')
    && field.ValueKind !== definition.valueKind
    && !(field.ControlType === 'DTM' && field.ValueKind === 'localDateTime')) {
    throw new Error(`ControlType "${field.ControlType}" conflicts with ValueKind "${field.ValueKind}" for "${field.ColumnName}".`);
  }

  return {
    ...field,
    ComponentType: componentType,
    ...(field.ControlType === 'ROV' ? { IsReadOnly: true } : {}),
    ...(definition.inputType && definition.inputType !== 'text' ? { InputType: definition.inputType } : {}),
    ...(definition.valueKind && !exactNumber && field.ValueKind === undefined
      ? { ValueKind: definition.valueKind } : {}),
  };
}
