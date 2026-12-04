import { schemaToFieldDefinitions, type SchemaFormFieldInput } from 'my-bs-controls/forms';
import type { UserRoleValues } from '../model/UserRoleModel';
export const USER_ROLE_FORM_SCHEMA: readonly SchemaFormFieldInput<UserRoleValues>[] = [
  {
    ColumnName: 'roleId', TableId: 8520, ColumnId: 85203, PhysicalColumnName: 'RoleId', LookupInputMode: 'combobox', SourceKey: 'Role', ActionKey: 'lookup.role',
    OptionColumns: [{ key: 'code', header: 'Code' }, { key: 'label', header: 'Name' }],
    ColumnHeader: 'Role',
    LabelKey: 'Role',
    ControlType: 'LKP',
    IsRequired: true,
    EmptyValue: null,
  },
];
export const USER_ROLE_FORM_FIELDS =
  schemaToFieldDefinitions<UserRoleValues>(USER_ROLE_FORM_SCHEMA);
