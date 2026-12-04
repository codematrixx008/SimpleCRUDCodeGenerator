import {
  schemaToFieldDefinitions,
  type SchemaFormFieldInput,
  type BsFormFieldAdapters,
  bsNullableNumericOptionAdapter,
} from 'my-bs-controls/forms';
import type { CityFormValues } from '../model/CityModel';

export const CITY_FORM_SCHEMA: readonly SchemaFormFieldInput<CityFormValues>[] = [
  {
    ColumnName: 'code', TableId: 8420, ColumnId: 84203, PhysicalColumnName: 'Code',
    ColumnHeader: 'Code',
    LabelKey: 'Code',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'name', TableId: 8420, ColumnId: 84202, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8420, ColumnId: 84205, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
  {
    ColumnName: 'stateId', TableId: 8420, ColumnId: 84204, PhysicalColumnName: 'StateId', SourceKey: 'State', ManageActionKey: 'manage.state', OptionLoadingMode: 'lazy', OptionSearchMode: 'server',
    ColumnHeader: 'State',
    LabelKey: 'State',
    ControlType: 'DRP',
    IsRequired: true,
  },
];

export const CITY_FORM_FIELDS = schemaToFieldDefinitions<CityFormValues>(CITY_FORM_SCHEMA);

export const CITY_FIELD_ADAPTERS: BsFormFieldAdapters<CityFormValues> = {
  stateId: bsNullableNumericOptionAdapter,
};
