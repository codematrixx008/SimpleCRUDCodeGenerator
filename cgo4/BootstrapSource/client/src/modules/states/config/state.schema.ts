import {
  schemaToFieldDefinitions,
  type SchemaFormFieldInput,
  type BsFormFieldAdapters,
  bsNullableNumericOptionAdapter,
} from 'my-bs-controls/forms';
import type { StateFormValues } from '../model/StateModel';

export const STATE_FORM_SCHEMA: readonly SchemaFormFieldInput<StateFormValues>[] = [
  {
    ColumnName: 'code', TableId: 8410, ColumnId: 84103, PhysicalColumnName: 'Code',
    ColumnHeader: 'Code',
    LabelKey: 'Code',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'name', TableId: 8410, ColumnId: 84102, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8410, ColumnId: 84105, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
  {
    ColumnName: 'countryId', TableId: 8410, ColumnId: 84104, PhysicalColumnName: 'CountryId', SourceKey: 'Country', ManageActionKey: 'manage.country', OptionLoadingMode: 'eager', OptionSearchMode: 'local',
    ColumnHeader: 'Country',
    LabelKey: 'Country',
    ControlType: 'DRP',
    IsRequired: true,
  },
];

export const STATE_FORM_FIELDS = schemaToFieldDefinitions<StateFormValues>(STATE_FORM_SCHEMA);

export const STATE_FIELD_ADAPTERS: BsFormFieldAdapters<StateFormValues> = {
  countryId: bsNullableNumericOptionAdapter,
};
