import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { RoleFormValues } from '../model/RoleModel';

export const ROLE_FORM_SCHEMA: readonly SchemaFormFieldInput<RoleFormValues>[] = [
  {
    ColumnName: 'code', TableId: 8480, ColumnId: 84803, PhysicalColumnName: 'Code',
    ColumnHeader: 'Code',
    LabelKey: 'Code',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 30,
  },
  {
    ColumnName: 'name', TableId: 8480, ColumnId: 84802, PhysicalColumnName: 'Name',
    ColumnHeader: 'Name',
    LabelKey: 'Name',
    ControlType: 'TXT',
    IsRequired: true,
    Length: 150,
  },
  {
    ColumnName: 'isActive', TableId: 8480, ColumnId: 84805, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
  },
  {
    ColumnName: 'description', TableId: 8480, ColumnId: 84804, PhysicalColumnName: 'Description',
    ColumnHeader: 'Description',
    LabelKey: 'Description',
    ControlType: 'TXT',
    Length: 500,
    EmptyValue: null,
  },
];

export const ROLE_FORM_FIELDS = schemaToFieldDefinitions<RoleFormValues>(ROLE_FORM_SCHEMA);
