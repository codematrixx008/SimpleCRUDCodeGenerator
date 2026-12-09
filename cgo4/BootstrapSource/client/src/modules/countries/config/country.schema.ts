import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import { rule } from 'my-bs-controls';
import type { CountryFormValues } from '../model/CountryModel';

export const COUNTRY_FORM_SCHEMA: readonly SchemaFormFieldInput<CountryFormValues>[] = [
  {
    ColumnName: 'isoCode', TableId: 8400, ColumnId: 84003, PhysicalColumnName: 'IsoCode',
    ColumnHeader: 'ISO Code',
    LabelKey: 'IsoCode',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 2,
  },
  {
    ColumnName: 'name', TableId: 8400, ColumnId: 84002, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8400, ColumnId: 84004, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
];

export const COUNTRY_FORM_FIELDS = schemaToFieldDefinitions<CountryFormValues>(
  COUNTRY_FORM_SCHEMA,
  {
    isoCode: [rule('pattern', { pattern: /^[a-z]{2}$/i }, 'Enter a two-letter ISO code.')],
  },
);
