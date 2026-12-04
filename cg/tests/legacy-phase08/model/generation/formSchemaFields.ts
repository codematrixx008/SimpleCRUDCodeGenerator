import type { FormSchemaColumn } from '../../models/generation/FormSchema';

const directProperties = [
  'ColumnHeader', 'LabelKey', 'ControlType', 'ValueKind', 'IsRequired', 'Length',
  'Precision', 'IsReadOnly', 'IsHidden', 'IncludedInForm', 'SourceKey',
  'ChoiceGroup', 'ChoiceValueMode', 'ActionKey', 'Placeholder', 'PlaceholderKey',
  'HelpText', 'HelpTextKey', 'IsDisabled', 'Clearable', 'Searchable', 'Creatable',
  'OptionLoadingMode', 'OptionSearchMode',
] as const;

function parseObject(raw: string, property: string): Record<string, unknown> {
  const value: unknown = JSON.parse(raw);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`${property} must contain a JSON object.`);
  }
  return value as Record<string, unknown>;
}

/** Initial projection for the reviewed Department TXT/DRP/CHK contract.
 * Unsupported populated settings fail explicitly rather than being silently lost.
 */
export function projectFormField(column: FormSchemaColumn, label?: string): Record<string, unknown> {
  const field = column.FieldName;
  if (!field || !column.ColumnHeader || !column.ControlType || column.IncludedInForm === false) {
    throw new Error(`Column ${column.ColumnId} is not configured for a bound form field.`);
  }
  if (!['TXT', 'DRP', 'CHK'].includes(column.ControlType)) {
    throw new Error(`Control type ${column.ControlType} is not supported by the first generation level.`);
  }
  if (label !== undefined && label !== column.ColumnHeader) {
    throw new Error(`Field ${field} has a placement label override. Review its translation contract first.`);
  }
  for (const key of ['ValueAdapterKey', 'Min', 'Max', 'Step', 'Precision', 'FormatJson',
    'OptionColumnsJson', 'OptionDependsOnJson', 'SourceKey', 'ChoiceGroup', 'ChoiceValueMode',
    'ActionKey', 'OptionLoadingMode', 'OptionSearchMode', 'ValueKind'] as const) {
    if (column[key] != null) throw new Error(`Field ${field}: ${key} needs a reviewed generation contract.`);
  }
  if (column.ControlType === 'CHK' && (column.IsRequired || column.Length != null)) {
    throw new Error(`Field ${field}: checkbox validation needs an explicit consent policy.`);
  }
  if (column.Length != null && (!Number.isInteger(column.Length) || column.Length < 0)) {
    throw new Error(`Field ${field}: invalid text length.`);
  }
  const result: Record<string, unknown> = {
    ColumnName: field,
    TableId: column.TableId,
    ColumnId: column.ColumnId,
    PhysicalColumnName: column.ColumnName,
  };
  for (const key of directProperties) {
    if (column[key] != null) result[key] = column[key];
  }
  if (column.OptionsJson != null) {
    const options: unknown = JSON.parse(column.OptionsJson);
    if (column.ControlType !== 'DRP' || !Array.isArray(options) || !options.every(option => {
      if (typeof option === 'string') return true;
      if (!option || typeof option !== 'object' || Array.isArray(option)) return false;
      const item = option as Record<string, unknown>;
      return Object.keys(item).every(key => ['Value', 'Label', 'LabelKey', 'Disabled'].includes(key)) &&
        (typeof item.Value === 'string' || typeof item.Value === 'number') &&
        (item.Label === undefined || typeof item.Label === 'string') &&
        (item.LabelKey === undefined || typeof item.LabelKey === 'string') &&
        (item.Disabled === undefined || typeof item.Disabled === 'boolean');
    })) throw new Error(`Field ${field}: unsupported static option format.`);
    result.Options = options;
  }
  if (column.ControlType === 'DRP' && !Array.isArray(result.Options)) {
    throw new Error(`Field ${field}: the initial dropdown contract requires static options.`);
  }
  if (column.ControlSettingsJson != null && Object.keys(parseObject(column.ControlSettingsJson, 'ControlSettingsJson')).length) {
    throw new Error(`Field ${field}: advanced control settings are not supported in this first level.`);
  }
  if (column.ValidationSettingsJson != null) {
    const settings = parseObject(column.ValidationSettingsJson, 'ValidationSettingsJson');
    for (const [key, value] of Object.entries(settings)) {
      if (key === 'EmptyValue' && value === null) result.EmptyValue = null;
      else if (key === 'Rules' && Array.isArray(value) && value.every(rule =>
        rule && typeof rule === 'object' && rule.Enabled === false)) continue;
      else throw new Error(`Field ${field}: validation setting ${key} needs a reviewed projection.`);
    }
  }
  return result;
}
