import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { UserCreateRequest } from '../model/UserModel';

export const USER_CREATE_SCHEMA: readonly SchemaFormFieldInput<UserCreateRequest>[] = [
  { ColumnName: 'userCode', TableId: 8470, ColumnId: 84702, PhysicalColumnName: 'UserCode', IsReadOnly: false, ColumnHeader: 'Login ID', LabelKey: 'LoginId', ControlType: 'TXT', IsRequired: true, Length: 50 },
  { ColumnName: 'displayName', TableId: 8470, ColumnId: 84703, PhysicalColumnName: 'DisplayName', IsReadOnly: false, ColumnHeader: 'Display name', LabelKey: 'DisplayName', ControlType: 'TXT', IsRequired: true, Length: 150 },
  { ColumnName: 'email', TableId: 8470, ColumnId: 84704, PhysicalColumnName: 'Email', IsReadOnly: false, ColumnHeader: 'Email', LabelKey: 'Email', ControlType: 'EML', Length: 254, EmptyValue: null },
  { ColumnName: 'isActive', TableId: 8470, ColumnId: 84705, PhysicalColumnName: 'IsActive', IsReadOnly: false, IsDisabled: false, ColumnHeader: 'Active', LabelKey: 'Active', ControlType: 'CHK' },
];
export const USER_CREATE_FIELDS = schemaToFieldDefinitions<UserCreateRequest>(USER_CREATE_SCHEMA);
