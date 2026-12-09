import { rule } from 'my-bs-controls';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { SchemaColumnDef } from 'my-bs-controls/enterprise-grid';
import { PHONE_IDS } from '../ids';
import type { PhoneSearchModel, PhoneFormValues } from '../model/PhoneModel';
/** Legacy Phone list column schema and shared form definitions. */
export const PHONE_GRID_SCHEMA: SchemaColumnDef<PhoneSearchModel>[] = [
  {
    Id: 1,
    ColumnName: 'phoneId',
    ColumnHeader: 'Phone ID',
    ColumnOrder: 1,
    DataType: 'Int',
    ComponentType: 'Textbox',
    IsHidden: true,
  },
  {
    Id: 2,
    ColumnName: 'employeeId',
    ColumnHeader: 'Employee ID',
    ColumnOrder: 2,
    DataType: 'Int',
    ComponentType: 'Textbox',
    width: 145,
    preview: { key: 'employee-summary', trigger: 'icon-click', label: 'Preview employee' },
  },
  {
    Id: 3,
    ColumnName: 'phoneType',
    ColumnHeader: 'Phone Type',
    ColumnOrder: 3,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 140,
  },
  {
    Id: 4,
    ColumnName: 'fullPhone',
    ColumnHeader: 'Phone Number',
    ColumnOrder: 4,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 200,
    isLink: true,
    openTab: PHONE_IDS.phoneDetail,
  },
  {
    Id: 5,
    ColumnName: 'dial',
    ColumnHeader: 'Dial',
    ColumnOrder: 5,
    DataType: 'Bit',
    ComponentType: 'Checkbox',
    width: 90,
  },
  {
    Id: 6,
    ColumnName: 'remarks',
    ColumnHeader: 'Remarks',
    ColumnOrder: 6,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 250,
  },
];
export const PHONE_TYPE_OPTIONS = ['Mobile', 'Residence', 'Business', 'Other'] as const;
export const PHONE_FORM_SCHEMA: readonly SchemaFormFieldInput<PhoneFormValues>[] = [
  {
    ColumnName: 'employeeId', TableId: 8320, ColumnId: 83202, PhysicalColumnName: 'employeeId', PlaceholderKey: 'SelectEmployee', Placeholder: 'Select Employee', SourceKey: 'PhoneOwner', OptionLoadingMode: 'lazy', OptionSearchMode: 'server',
    ColumnHeader: 'Employee',
    LabelKey: 'Employee',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'phoneType', TableId: 8320, ColumnId: 83203, PhysicalColumnName: 'phoneType', Options: PHONE_TYPE_OPTIONS, RetainCurrentOption: true, PlaceholderKey: 'SelectPhoneType', Placeholder: 'Select Phone Type',
    ColumnHeader: 'Phone Type',
    LabelKey: 'PhoneType',
    ControlType: 'CMB',
    IsRequired: true,
    Length: 60,
  },
  { ColumnName: 'dial', TableId: 8320, ColumnId: 83205, PhysicalColumnName: 'dial', ColumnHeader: 'Dial', LabelKey: 'Dial', ControlType: 'CHK' },
  {
    ColumnName: 'fullPhone', TableId: 8320, ColumnId: 83204, PhysicalColumnName: 'fullPhone',
    ColumnHeader: 'Phone Number',
    LabelKey: 'PhoneNumber',
    ControlType: 'TEL',
    IsRequired: true,
    Length: 60,
  },
  {
    ColumnName: 'remarks', TableId: 8320, ColumnId: 83206, PhysicalColumnName: 'remarks',
    ColumnHeader: 'Remarks',
    LabelKey: 'Remarks',
    ControlType: 'TXT',
    Length: 500,
  },
];

export const PHONE_FORM_FIELDS = schemaToFieldDefinitions<PhoneFormValues>(PHONE_FORM_SCHEMA, {
  employeeId: [rule('pattern', { pattern: /^[1-9]\d*$/ }), rule('max', { max: 2147483647 })],
});
