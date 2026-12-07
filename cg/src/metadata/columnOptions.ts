import type { AppColumn } from '../models/AppColumn';
import { emptyExtendedProperties } from '../model/columnProperties';
import { emptySqlColumnProperties } from '../model/sqlColumnProperties';

export const dataTypes = ['text', 'integer', 'decimal', 'float', 'boolean', 'date', 'time', 'datetime'];
export const controlTypes: Record<string, string> = {
  TXT: 'Text', TXA: 'Text Area', EML: 'Email', TEL: 'Phone', URL: 'Website',
  NUM: 'Number', DEC: 'Decimal', SPN: 'Spinner', CUR: 'Currency', PCT: 'Percent', CHK: 'Checkbox', SWT: 'Switch',
  DRP: 'Dropdown', CMB: 'Combobox', LKP: 'Lookup', DAT: 'Date',
  TIM: 'Time', DTM: 'Date Time', RTE: 'Rich Text', MCB: 'Multi-select',
  RAD: 'Radio', JSE: 'JSON Editor', ROV: 'Read-only value',
};
export const valueKinds: Record<string, string> = {
  text: 'Text', integer: 'Integer', decimal: 'Decimal', float: 'Float', boolean: 'Boolean',
  day: 'Date', date: 'Date', time: 'Time', instant: 'Date Time', localDateTime: 'Local Date Time',
  phone: 'Phone', percent: 'Percent', currency: 'Currency', bigint: 'Large Integer', json: 'JSON', guid: 'GUID',
};

export function emptyColumn(tableId: number): AppColumn {
  return {
    columnId: 0, tableId, columnName: '', dataType: 'text', fieldName: null,
    columnHeader: null, labelKey: null, controlType: null, valueKind: null,
    isRequired: null, length: null, precision: null, isReadOnly: null,
    isHidden: null, includedInForm: null, sourceKey: null, choiceGroupId: null,
    choiceValueMode: null, actionKey: null,
    ...emptyExtendedProperties(),
    ...emptySqlColumnProperties(),
  };
}

export function controlLabel(value: string | null): string {
  return value === null ? 'None' : controlTypes[value] ?? 'Existing control';
}
