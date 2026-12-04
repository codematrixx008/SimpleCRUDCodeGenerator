import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { UserFormValues } from '../model/UserModel';
export const USER_FORM_SCHEMA: readonly SchemaFormFieldInput<UserFormValues>[] = [
  {
    ColumnName: 'id', TableId: 8470, ColumnId: 84701, PhysicalColumnName: 'UserId',
    ColumnHeader: 'User ID',
    LabelKey: 'UserId',
    ControlType: 'NUM',
    Precision: 0,
    IsReadOnly: true,
  },
  {
    ColumnName: 'userCode', TableId: 8470, ColumnId: 84702, PhysicalColumnName: 'UserCode',
    ColumnHeader: 'Login ID',
    LabelKey: 'LoginId',
    ControlType: 'TXT',
    IsReadOnly: true,
  },
  {
    ColumnName: 'displayName', TableId: 8470, ColumnId: 84703, PhysicalColumnName: 'DisplayName',
    ColumnHeader: 'Display name',
    LabelKey: 'DisplayName',
    ControlType: 'TXT',
    IsReadOnly: true,
  },
  {
    ColumnName: 'employeeId', TableId: 8470, ColumnId: 84704, PhysicalColumnName: 'EmployeeId',
    ColumnHeader: 'Employee ID',
    LabelKey: 'EmployeeId',
    ControlType: 'NUM',
    Precision: 0,
    IsReadOnly: true,
  },
  {
    ColumnName: 'isActive', TableId: 8470, ColumnId: 84705, PhysicalColumnName: 'IsActive',
    ColumnHeader: 'Active',
    LabelKey: 'Active',
    ControlType: 'CHK',
    IsReadOnly: true,
    IsDisabled: true,
  },
  {
    ColumnName: 'activatedUtc', TableId: 8470, ColumnId: 84706, PhysicalColumnName: 'ActivatedUtc',
    ColumnHeader: 'Activated',
    LabelKey: 'ActivatedUtc',
    ControlType: 'DTM',
    ValueKind: 'instant',
    IsReadOnly: true,
  },
  {
    ColumnName: 'createdUtc', TableId: 8470, ColumnId: 84707, PhysicalColumnName: 'CreatedUtc',
    ColumnHeader: 'Created',
    LabelKey: 'CreatedUtc',
    ControlType: 'DTM',
    ValueKind: 'instant',
    IsReadOnly: true,
  },
];
export const USER_FORM_FIELDS = schemaToFieldDefinitions<UserFormValues>(USER_FORM_SCHEMA);
