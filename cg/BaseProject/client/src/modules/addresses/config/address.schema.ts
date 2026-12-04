import { rule } from 'my-bs-controls';
import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { SchemaColumnDef } from 'my-bs-controls/enterprise-grid';
import { ADDRESS_IDS } from '../ids';
import type { AddressSearchModel, AddressFormValues } from '../model/AddressModel';
/** Legacy Address list column schema and shared form definitions. */
export const ADDRESS_GRID_SCHEMA: SchemaColumnDef<AddressSearchModel>[] = [
  {
    Id: 1,
    ColumnName: 'addressId',
    ColumnHeader: 'Address ID',
    ColumnOrder: 1,
    DataType: 'Int',
    ComponentType: 'Textbox',
    IsHidden: true,
  },
  {
    Id: 2,
    ColumnName: 'entityTypeName',
    ColumnHeader: 'Entity Type',
    ColumnOrder: 2,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 150,
  },
  {
    Id: 3,
    ColumnName: 'entityId',
    ColumnHeader: 'Entity ID',
    ColumnOrder: 3,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 130,
  },
  {
    Id: 4,
    ColumnName: 'addressType',
    ColumnHeader: 'Address Type',
    ColumnOrder: 4,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 130,
  },
  {
    Id: 5,
    ColumnName: 'completeAddress',
    ColumnHeader: 'Complete Address',
    ColumnOrder: 5,
    DataType: 'Varchar',
    ComponentType: 'Textbox',
    width: 310,
    isLink: true,
    openTab: ADDRESS_IDS.addressDetail,
  },
  {
    Id: 6,
    ColumnName: 'map',
    ColumnHeader: 'Map',
    ColumnOrder: 6,
    DataType: 'Bit',
    ComponentType: 'Checkbox',
    width: 85,
  },
];
export const ADDRESS_TYPE_OPTIONS = ['Mailing', 'Business', 'Home', 'Other'] as const;
export const ADDRESS_FORM_SCHEMA: readonly SchemaFormFieldInput<AddressFormValues>[] = [
  {
    ColumnName: 'entityTypeId', TableId: 8330, ColumnId: 83402, PhysicalColumnName: 'entityTypeId', PlaceholderKey: 'SelectEntityType', Placeholder: 'Select Entity Type',
    ColumnHeader: 'Entity Type',
    LabelKey: 'EntityType',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'entityId', TableId: 8330, ColumnId: 83302, PhysicalColumnName: 'entityId', PlaceholderKey: 'SelectOwner', Placeholder: 'Select Owner',
    ColumnHeader: 'Owner',
    LabelKey: 'Owner',
    ControlType: 'CMB',
    IsRequired: true,
    Length: 100,
  },
  {
    ColumnName: 'addressType', TableId: 8330, ColumnId: 83303, PhysicalColumnName: 'addressType', Options: ADDRESS_TYPE_OPTIONS, RetainCurrentOption: true, PlaceholderKey: 'SelectAddressType', Placeholder: 'Select Address Type',
    ColumnHeader: 'Address Type',
    LabelKey: 'AddressType',
    ControlType: 'CMB',
    IsRequired: true,
  },
  {
    ColumnName: 'completeAddress', TableId: 8330, ColumnId: 83304, PhysicalColumnName: 'completeAddress', Rows: 4,
    ColumnHeader: 'Complete Address',
    LabelKey: 'CompleteAddress',
    ControlType: 'TXA',
    IsRequired: true,
    Length: 2000,
  },
  { ColumnName: 'map', TableId: 8330, ColumnId: 83305, PhysicalColumnName: 'map', ColumnHeader: 'Map', LabelKey: 'Map', ControlType: 'CHK' },
];

export const ADDRESS_FORM_FIELDS = schemaToFieldDefinitions<AddressFormValues>(
  ADDRESS_FORM_SCHEMA,
  {
    entityTypeId: [rule('pattern', { pattern: /^[1-9]\d*$/ }), rule('max', { max: 2147483647 })],
    addressType: [
      rule('pattern', { pattern: new RegExp('^(?:' + ADDRESS_TYPE_OPTIONS.join('|') + ')$') }),
    ],
  },
);
